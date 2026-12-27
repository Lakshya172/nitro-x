import { Fleet, type Car } from './driving'
import { circuit } from './grounds'
import { Pilot } from './bot'
import { Progress, signedDistance } from './progress'
import { tuning, type DriverInput, type GridSettings } from './contracts'
import { clamp } from './controller'

const nitro = tuning.nitro
const names = ['You', 'Nova', 'Vega', 'Onyx']
const empty = (): DriverInput => ({ steer: 0, throttle: 0, brake: 0, nitro: false })
export class Racer {
  readonly pilot: Pilot | undefined
  readonly name: string
  readonly progress: Progress
  charge: number = nitro.initial
  boost = false
  pickups = 0
  recoveries = 0
  constructor(
    readonly car: Car,
    readonly index: number,
    settings: GridSettings,
    slot: number,
  ) {
    this.name = settings.mode === 'private' ? settings.drivers[index]!.name : names[index]!
    this.progress = new Progress(circuit.plan.grid[slot]!)
    if (index && settings.mode === 'solo') this.pilot = new Pilot(settings.difficulty, index)
  }
  activate(input: DriverInput) {
    this.boost =
      input.nitro &&
      this.charge > 1e-8 &&
      input.throttle > 0 &&
      !input.brake &&
      this.car.current.speed >= -0.1
    if (this.boost) this.charge = Math.max(0, this.charge - 1 / (nitro.fullSeconds * tuning.stepHz))
    if (this.charge < 1e-8) this.charge = 0
  }
}

export class Pickup {
  readonly at
  readonly position
  readyAt = 0
  private touching = 0
  constructor(index: number) {
    this.at = circuit.plan.pickups[index]!
    this.position = circuit.position(this.at)
  }
  visit(r: Racer, tick: number) {
    const f = r.progress.frame
    const bit = 1 << r.index
    const p = r.car.current
    if (
      Math.abs(signedDistance(this.at.distance, f.distance)) > 4 ||
      (p.x - this.position.x) ** 2 + (p.z - this.position.z) ** 2 > nitro.radius ** 2
    ) {
      this.touching &= ~bit
      return
    }
    const entered = !(this.touching & bit)
    this.touching |= bit
    if (entered && tick >= this.readyAt && r.charge < nitro.capacity) {
      r.charge = clamp(r.charge + nitro.pickup, 0, nitro.capacity)
      r.pickups++
      this.readyAt = tick + tuning.stepHz * nitro.respawnSeconds
    }
  }
}
export interface Result {
  id: string
  name: string
  rank: number
  laps: number
  distance: number
  total: number
}
export const compare = (a: Racer, b: Racer) =>
  b.progress.total - a.progress.total || a.index - b.index
export class Race {
  readonly fleet: Fleet
  readonly racers: Racer[]
  readonly order: Racer[]
  readonly pickups = circuit.plan.pickups.map((_, i) => new Pickup(i))
  private inputs: DriverInput[]
  private boosts: boolean[]
  readonly duration: number
  readonly countdown = tuning.countdownSeconds * tuning.stepHz
  tick = 0
  paused = false
  results?: readonly Result[]
  botMs = 0
  physicsMs = 0
  constructor(readonly settings: GridSettings) {
    if (
      ![1, 3, 5, 10].includes(settings.minutes) ||
      ![2, 3, 4].includes(settings.racers) ||
      settings.trackId !== circuit.spec.id ||
      (settings.mode === 'private'
        ? settings.drivers.length !== settings.racers ||
          new Set(settings.drivers.map((d) => d.id)).size !== settings.racers
        : settings.mode !== 'solo' || !['Easy', 'Medium', 'Hard'].includes(settings.difficulty))
    )
      throw Error('Invalid race configuration')
    const slots = [2, 0, 1, 3].slice(0, settings.racers)
    this.duration = settings.minutes * 60 * tuning.stepHz
    this.fleet = new Fleet(
      slots.map((i) => circuit.plan.grid[i]!),
      settings.mode === 'private' ? settings.drivers.map((d) => d.id) : undefined,
    )
    this.racers = this.fleet.cars.map((car, i) => new Racer(car, i, settings, slots[i]!))
    this.order = [...this.racers].sort(compare)
    this.inputs = this.racers.map(empty)
    this.boosts = this.racers.map(() => false)
  }
  get player() {
    return this.racers[0]!
  }
  get remaining() {
    return Math.max(0, this.duration - this.fleet.tick)
  }
  get phase() {
    return this.results
      ? 'results'
      : this.paused
        ? 'paused'
        : this.tick < this.countdown
          ? 'countdown'
          : 'racing'
  }
  pause(value: boolean) {
    this.paused = value
    if (!value)
      for (const racer of this.racers) Object.assign(racer.car.previous, racer.car.current)
  }
  recover(r: Racer) {
    if (this.phase !== 'racing') return
    let spot = r.progress.recover(r.progress.slot.offset)
    for (const offset of [spot.offset, 0, 4.8, -4.8, 9, -9]) {
      spot = r.progress.recover(offset)
      const p = circuit.position(spot)
      if (
        !this.racers.some(
          (other) =>
            other !== r && Math.hypot(other.car.current.x - p.x, other.car.current.z - p.z) < 4,
        )
      )
        break
    }
    r.car.reset(spot)
    r.pilot?.clear()
    r.boost = false
    r.recoveries++
  }
  step(player: DriverInput, remote?: ReadonlyMap<string, Readonly<DriverInput>>) {
    if (this.paused || this.results || this.fleet.disposed) return
    this.tick++
    if (this.tick <= this.countdown) return
    const start = performance.now()
    for (const racer of this.racers) {
      const i = racer.index,
        input = this.inputs[i]!
      const command = remote?.get(racer.car.id)
      if (command) Object.assign(input, command)
      else if (racer.pilot) racer.pilot.drive(racer, this.racers, this.fleet.tick, input)
      else if (!i) Object.assign(input, player)
      else {
        input.throttle = input.brake = input.steer = 0
        input.nitro = false
      }
      racer.activate(input)
      this.boosts[i] = racer.boost
    }
    const before = performance.now()
    this.botMs += before - start
    this.fleet.advance(this.inputs, this.boosts)
    this.physicsMs += performance.now() - before
    for (const r of this.racers) {
      if (!r.progress.accept(r.car.current) || r.pilot?.needsRecovery) {
        this.recover(r)
        continue
      }
      for (const pickup of this.pickups) pickup.visit(r, this.fleet.tick)
    }
    this.order.sort(compare)
    if (!this.remaining)
      this.results = Object.freeze(
        this.order.map((r, i) =>
          Object.freeze({
            id: r.car.id,
            name: r.name,
            rank: i + 1,
            laps: r.progress.laps,
            distance: r.progress.distance,
            total: r.progress.total,
          }),
        ),
      )
  }
  dispose() {
    this.fleet.dispose()
  }
}
