import { TickClock } from '../game/clock'
import type { DriverInput, PrivateSettings } from '../game/contracts'
import { Race } from '../game/race'
import { neutral, type Transport } from './contracts'
import { Commands, decodeState, encodeInput, encodeState, snapshotHz } from './protocol'
import { Replica, type RaceDisplay } from './replica'

export class StartGate {
  readonly loaded = new Set<number>()
  readonly ack = new Set<number>()
  start = 0
  committed = false
  constructor(private count: number) {}
  plan(now: number) {
    if (this.start || this.loaded.size !== this.count) return false
    this.start = now + 2000
    return true
  }
  confirm(index: number, time: number, now: number) {
    if (
      !this.start ||
      time !== this.start ||
      now >= time - 200 ||
      this.committed ||
      !this.loaded.has(index)
    )
      return false
    this.ack.add(index)
    this.committed = this.ack.size === this.count
    return this.committed
  }
}

export class Round {
  readonly display: RaceDisplay
  readonly host?: Race
  readonly guest?: Replica
  readonly clock = new TickClock()
  readonly gate: StartGate
  readonly stats = {
    ticks: 0,
    simulation: 0,
    packets: 0,
    processing: 0,
    frames: 0,
    serialization: 0,
    size: 0,
    corrections: 0,
    error: 0,
    peak: 0,
  }
  private commands: Commands[]
  private inputs = new Map<string, DriverInput>()
  private resets: number[] = []
  private last = neutral()
  private seq = 0
  private stepNo = 0
  private running = false
  private final?: ArrayBuffer
  input = neutral()
  constructor(
    readonly settings: PrivateSettings,
    readonly index: number,
    readonly epoch: number,
    private links: Map<number, Transport>,
  ) {
    this.gate = new StartGate(settings.racers - 1)
    this.commands = settings.drivers.map((driver, i) => {
      const command = new Commands(epoch, i)
      if (i) this.inputs.set(driver.id, command.value)
      return command
    })
    if (index === 0) this.display = this.host = new Race(settings)
    else this.display = this.guest = new Replica(settings, index)
  }
  receive(index: number, bytes: ArrayBuffer, ordered: boolean) {
    if (!this.gate.committed || this.display.results) return
    const before = performance.now(),
      stats = this.stats
    if (this.host) {
      if (index > 0 && !ordered) this.commands[index]?.accept(bytes, this.host.tick)
    } else if (!index && this.guest) {
      const s = decodeState(bytes, this.epoch, this.settings.racers, this.settings.minutes * 3600)
      if (s && ordered === (s.phase === 2) && this.guest.apply(s) && s.phase === 1) {
        const error = this.guest.correction
        stats.corrections++
        stats.error += error
        stats.peak = Math.max(stats.peak, error)
      }
    }
    stats.packets++
    stats.processing += performance.now() - before
  }
  reset(index: number) {
    const r = this.host
    if (!r || r.phase !== 'racing' || r.tick < (this.resets[index] ?? 0)) return
    this.resets[index] = r.tick + 90
    r.recover(r.racers[index]!)
  }
  interrupt(i: number) {
    this.commands[i]?.clear()
  }
  private sendInput() {
    const s = this.guest?.buffer.latest
    if (!s) return
    this.links.get(0)?.send(encodeInput(this.epoch, this.index, ++this.seq, s.tick, this.input))
    Object.assign(this.last, this.input)
  }
  release() {
    Object.assign(this.input, neutral())
    if (this.guest) this.sendInput()
  }
  resend(index: number) {
    if (this.final) this.links.get(index)?.send(this.final, true)
  }
  private step = () => {
    if (this.display.results) return
    const r = this.host,
      stats = this.stats,
      t = performance.now()
    if (r) {
      for (const cmd of this.commands) cmd.sample(r.tick)
      r.step(this.input, this.inputs)
      stats.simulation += performance.now() - t
      if (r.tick % Math.round(60 / snapshotHz) === 0 || r.results) {
        const before = performance.now()
        const message = encodeState(r, this.epoch, this.commands)
        stats.frames++
        stats.size = message.byteLength
        stats.serialization += performance.now() - before
        if (r.results) this.final = message
        for (const peer of this.links.values()) peer.send(message, !!r.results)
      }
    } else {
      const a = this.input,
        b = this.last
      if (
        ++this.stepNo % 2 === 0 ||
        a.throttle !== b.throttle ||
        a.steer !== b.steer ||
        a.brake !== b.brake ||
        a.nitro !== b.nitro
      )
        this.sendInput()
      this.guest!.step(this.seq, a)
      stats.simulation += performance.now() - t
    }
    stats.ticks++
  }
  advance(hostNow: number) {
    if (!this.gate.committed || this.display.results || hostNow < this.gate.start) return
    if (!this.running) {
      this.running = true
      this.clock.advance(this.gate.start, this.step)
    }
    this.clock.advance(hostNow, this.step)
  }
  dispose() {
    this.host?.dispose()
    this.guest?.dispose()
  }
}
