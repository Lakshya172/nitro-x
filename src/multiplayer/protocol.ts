import { pose, type Pose } from '../game/driving'
import type { Race } from '../game/race'
import type { DriverInput } from '../game/contracts'
import { neutral } from './contracts'

export const snapshotHz = 20
export const bufferTicks = 5
const inputTag = 0x4e580101,
  stateTag = 0x4e580102
export function encodeInput(
  epoch: number,
  index: number,
  seq: number,
  tick: number,
  input: DriverInput,
) {
  const u = new Uint32Array(8),
    f = new Float32Array(u.buffer)
  u.set([inputTag, epoch, index, seq, tick])
  f[5] = input.steer
  f[6] = input.throttle
  f[7] = input.brake
  // High bit of the roster index carries nitro.
  if (input.nitro) u[2] = index | 0x80000000
  return u.buffer
}
export class Commands {
  seq = 0
  last = -1
  value = neutral()
  constructor(
    readonly epoch: number,
    readonly index: number,
  ) {}
  accept(bytes: ArrayBuffer, tick: number) {
    if (bytes.byteLength !== 32) return false
    const u = new Uint32Array(bytes),
      f = new Float32Array(bytes)
    const seq = u[3]!,
      at = u[4]!,
      steer = f[5]!,
      throttle = f[6]!,
      brake = f[7]!
    if (
      u[0] !== inputTag ||
      u[1] !== this.epoch ||
      (u[2]! & 0x7fffffff) !== this.index ||
      seq <= this.seq ||
      seq > this.seq + 2048 ||
      at > tick + 24 ||
      at + 60 < tick ||
      !Number.isFinite(steer + throttle + brake) ||
      Math.abs(steer) > 1 ||
      throttle < 0 ||
      throttle > 1 ||
      brake < 0 ||
      brake > 1
    )
      return false
    this.seq = seq
    this.last = tick
    Object.assign(this.value, { steer, throttle, brake, nitro: !!(u[2]! >>> 31) })
    return true
  }
  sample(tick: number) {
    if (tick - this.last > 15) this.clear()
    return this.value
  }
  clear() {
    this.value.brake = this.value.steer = this.value.throttle = 0
    this.value.nitro = false
  }
}

const fields = ['x', 'y', 'z', 'yaw', 'speed', 'slip', 'steer', 'roll', 'pitch', 'spin'] as const
const stride = 20,
  header = 7
export type Vehicle = {
  id: number
  ack: number
  pose: Pose
  charge: number
  boost: boolean
  total: number
  laps: number
  distance: number
  recoveries: number
  rank: number
  next: number
}
export type Snapshot = {
  tick: number
  remaining: number
  mask: number
  cars: Vehicle[]
  phase: number
}
export function encodeState(r: Race, epoch: number, commands: Commands[]) {
  const u = new Uint32Array(header + stride * r.racers.length),
    f = new Float32Array(u.buffer)
  let mask = 0
  r.pickups.forEach((p, i) => {
    if (p.readyAt <= r.fleet.tick) mask |= 1 << i
  })
  u.set([
    stateTag,
    epoch,
    r.tick,
    r.remaining,
    mask,
    r.racers.length,
    r.results ? 2 : r.tick < r.countdown ? 0 : 1,
  ])
  for (let i = 0; i < r.racers.length; i++) {
    const a = r.racers[i]!,
      k = header + i * stride
    const p = a.car.current
    u[k] = i
    u[k + 1] = commands[i]!.seq
    fields.forEach((key, j) => {
      f[k + 2 + j] = p[key]
    })
    f[k + 12] = a.charge
    f[k + 13] = a.progress.total
    f[k + 14] = r.results ? Math.floor(a.progress.distance) : a.progress.distance
    u[k + 15] = a.progress.laps
    u[k + 16] = a.recoveries
    u[k + 17] = r.order.indexOf(a) + 1
    u[k + 18] = Number(a.boost) + 2 * Number(p.braking)
    u[k + 19] = a.progress.nextCheckpoint
  }
  return u.buffer
}
export function decodeState(
  bytes: ArrayBuffer,
  epoch: number,
  count: number,
  duration: number,
): Snapshot | undefined {
  if (bytes.byteLength !== 4 * (header + stride * count) || count < 2 || count > 4) return
  const u = new Uint32Array(bytes),
    f = new Float32Array(bytes),
    tick = u[2]!,
    remaining = u[3]!,
    phase = u[6]!
  if (
    u[0] !== stateTag ||
    u[1] !== epoch ||
    u[5] !== count ||
    u[4]! >= 1 << 14 ||
    tick > duration + 180 ||
    remaining !== duration - Math.max(0, tick - 180) ||
    phase !== (remaining === 0 ? 2 : tick < 180 ? 0 : 1)
  )
    return
  const cars: Vehicle[] = []
  for (let i = 0; i < count; i++) {
    const k = header + i * stride,
      p = pose()
    for (const [j, key] of fields.entries()) {
      const v = f[k + 2 + j]!
      if (!Number.isFinite(v) || Math.abs(v) > 1000000) return
      p[key] = v
    }
    const charge = f[k + 12]!,
      total = f[k + 13]!,
      distance = f[k + 14]!,
      rank = u[k + 17]!,
      flags = u[k + 18]!
    if (
      u[k] !== i ||
      Math.abs(p.x) > 2000 ||
      Math.abs(p.z) > 2000 ||
      Math.abs(p.y) > 100 ||
      Math.abs(p.speed) > 200 ||
      Math.abs(p.slip) > 200 ||
      !Number.isFinite(charge + total + distance) ||
      charge < 0 ||
      charge > 1 ||
      Math.abs(total) > 100000 ||
      distance < 0 ||
      distance > 5000 ||
      u[k + 15]! > 100 ||
      rank < 1 ||
      rank > count ||
      cars.some((c) => c.rank === rank) ||
      flags > 3 ||
      u[k + 19]! >= 24
    )
      return
    p.braking = !!(flags & 2)
    cars.push({
      id: i,
      ack: u[k + 1]!,
      pose: p,
      charge,
      boost: !!(flags & 1),
      total,
      laps: u[k + 15]!,
      distance,
      recoveries: u[k + 16]!,
      rank,
      next: u[k + 19]!,
    })
  }
  return { tick, remaining, phase, mask: u[4]!, cars }
}
export class NetworkClock {
  offset = 0
  rtt = 0
  private best = Infinity
  get synchronized() {
    return Number.isFinite(this.best)
  }
  sample(sent: number, remote: number, now: number) {
    const delay = now - sent
    if (!Number.isFinite(delay + remote) || delay < 0 || delay > 5000 || remote < 0) return
    this.rtt = Math.round(delay)
    if (delay <= this.best + 2) this.offset = remote + delay / 2 - now
    this.best = Math.min(delay, this.best + 1)
  }
}
export class SnapshotBuffer {
  latest?: Snapshot
  private list: Snapshot[] = []
  push(s: Snapshot) {
    if (this.latest && s.tick <= this.latest.tick) return false
    this.latest = s
    this.list.push(s)
    if (this.list.length > 10) this.list.shift()
    return true
  }
  sample(index: number, tick: number, out: Pose) {
    if (!this.latest) return
    const target = tick - bufferTicks
    const next = this.list.findIndex((s) => s.tick >= target)
    const b = next < 0 ? this.latest : this.list[next]!,
      a = next > 0 ? this.list[next - 1]! : b
    const from = a.cars[index]!,
      to = b.cars[index]!
    Object.assign(out, to.pose)
    if (b === a || from.recoveries !== to.recoveries) return
    const ratio = (target - a.tick) / (b.tick - a.tick)
    for (const key of fields) out[key] = from.pose[key] + (to.pose[key] - from.pose[key]) * ratio
  }
}
