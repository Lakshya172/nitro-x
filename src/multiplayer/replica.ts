import { steeringLimit, clamp } from '../game/controller'
import { vehicle } from '../config/vehicle'
import type { DriverInput, PrivateSettings } from '../game/contracts'
import { Fleet, pose, type Pose } from '../game/driving'
import { circuit } from '../game/grounds'
import { Pickup, type Result } from '../game/race'
import { SnapshotBuffer, type Snapshot } from './protocol'

interface DriverView {
  name: string
  car: { id: string; previous: Pose; current: Pose }
  progress: { laps: number }
  boost: boolean
  charge: number
  recoveries: number
}
export interface RaceDisplay {
  tick: number
  countdown: number
  remaining: number
  fleet: { tick: number }
  pickups: Pickup[]
  racers: DriverView[]
  player: DriverView
  order: DriverView[]
  results?: readonly Result[]
}
type Command = { seq: number; input: DriverInput }
// Only the local car has a prediction body. There is no scoring, collection
// or remote authority in this world. Rebase it on every accepted host pose.
export class Replica implements RaceDisplay {
  readonly buffer = new SnapshotBuffer()
  readonly countdown = 180
  readonly fleet = { tick: 0 }
  readonly pickups = circuit.plan.pickups.map((_, i) => new Pickup(i))
  readonly racers: DriverView[]
  readonly order: DriverView[]
  readonly player: DriverView
  readonly prediction: Fleet
  private history: Command[] = []
  private age = 0
  private dx = 0
  private dz = 0
  private angle = 0
  correction = 0
  tick = 0
  remaining: number
  results?: readonly Result[]
  constructor(
    settings: PrivateSettings,
    readonly index: number,
  ) {
    this.remaining = settings.minutes * 3600
    const grid = [2, 0, 1, 3].map((i) => circuit.plan.grid[i]!)
    this.prediction = new Fleet([grid[index]])
    this.racers = settings.drivers.map(({ id, name }, i) => {
      const slot = grid[i]!,
        f = circuit.at(slot.distance)
      const p = { ...pose(), ...circuit.position(slot), yaw: Math.atan2(-f.tx, -f.tz) }
      return {
        name,
        car: { id, current: p, previous: { ...p } },
        progress: { laps: 0 },
        charge: 0.3,
        boost: false,
        recoveries: 0,
      }
    })
    this.player = this.racers[index]!
    this.order = [...this.racers]
  }
  private advance(input: DriverInput) {
    this.prediction.advance(
      [input],
      [
        input.nitro &&
          input.throttle > 0 &&
          !input.brake &&
          this.player.charge > 0 &&
          this.prediction.cars[0]!.current.speed >= -0.1,
      ],
    )
  }
  apply(s: Snapshot) {
    if (this.results || !this.buffer.push(s)) return false
    const local = s.cars[this.index]!,
      p = local.pose,
      b = this.prediction.cars[0]!
    const reset = this.player.recoveries !== local.recoveries || s.phase === 2
    this.age = 0
    this.tick = s.tick
    this.remaining = s.remaining
    this.fleet.tick = Math.max(0, s.tick - this.countdown)
    this.pickups.forEach((item, i) => (item.readyAt = s.mask & (1 << i) ? 0 : Infinity))
    s.cars.forEach((v, i) => {
      const r = this.racers[i]!
      this.order[v.rank - 1] = r
      r.progress.laps = v.laps
      r.charge = v.charge
      r.boost = v.boost
      r.recoveries = v.recoveries
      if (!this.fleet.tick || reset) {
        Object.assign(r.car.previous, v.pose)
        Object.assign(r.car.current, v.pose)
      }
    })
    if (s.phase === 2) {
      this.results = Object.freeze(
        s.cars
          .map((v, i) =>
            Object.freeze({
              name: this.racers[i]!.name,
              id: this.racers[i]!.car.id,
              rank: v.rank,
              laps: v.laps,
              distance: v.distance,
              total: v.total,
            }),
          )
          .sort((a, b) => a.rank - b.rank),
      )
      return true
    }
    if (s.phase === 0) return true
    const sn = Math.sin(p.yaw),
      cs = Math.cos(p.yaw)
    b.body.setTranslation({ x: p.x, y: p.y + vehicle.halfHeight, z: p.z }, true)
    b.body.setRotation({ x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) }, true)
    b.body.setLinvel({ x: -sn * p.speed + cs * p.slip, y: 0, z: -cs * p.speed - sn * p.slip }, true)
    b.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    Object.assign(b.current, p)
    b.motor.steer = clamp(p.steer / steeringLimit(p.speed), -1, 1)
    this.history = reset ? [] : this.history.filter((cmd) => cmd.seq > local.ack)
    for (const cmd of this.history) this.advance(cmd.input)
    const visual = this.player.car.current
    this.dx = visual.x - b.current.x
    this.dz = visual.z - b.current.z
    this.angle = visual.yaw - b.current.yaw
    this.correction = Math.hypot(this.dx, this.dz)
    if (reset || this.correction > 4 || Math.abs(this.angle) > 0.8) {
      this.dx = this.dz = this.angle = 0
      Object.assign(visual, b.current)
      Object.assign(this.player.car.previous, visual)
    }
    return true
  }
  step(seq: number, input: DriverInput) {
    const s = this.buffer.latest
    if (!s || this.results || this.age >= 12) return
    this.age++
    for (let i = 0; i < this.racers.length; i++) {
      const { current, previous } = this.racers[i]!.car
      Object.assign(previous, current)
      if (i !== this.index) this.buffer.sample(i, s.tick + this.age, current)
      else if (s.phase === 1) {
        this.history.push({ seq, input: { ...input } })
        if (this.history.length > 12) this.history.shift()
        this.advance(input)
        Object.assign(current, this.prediction.cars[0]!.current)
        current.x += this.dx *= 0.73
        current.z += this.dz *= 0.73
        current.yaw += this.angle *= 0.73
      }
    }
  }
  dispose() {
    this.prediction.dispose()
  }
}
