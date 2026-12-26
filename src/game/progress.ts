import { circuit as track, emptyFrame, type TrackAddress } from './grounds'
import type { Pose } from './driving'
import { vehicle } from '../config/vehicle'
import { tuning } from './contracts'

const finish = track.spec.finishDistance
const count = track.plan.checkpoints.length
const stride = track.length / count
const maxTravel = (vehicle.topSpeed * tuning.nitro.speedMultiplier) / tuning.stepHz + 0.47
export const signedDistance = (to: number, from: number) => {
  const delta = to - from
  return delta > track.length / 2
    ? delta - track.length
    : delta < -track.length / 2
      ? delta + track.length
      : delta
}

// Progress is signed from the finish stripe. The first crossing starts lap one.
// Keep the previous *accepted* sample even when a move is rejected.
export class Progress {
  readonly frame = emptyFrame()
  private sample = emptyFrame()
  private x: number
  private z: number
  total: number
  private gate = -1
  constructor(readonly slot: TrackAddress) {
    const p = track.position(slot)
    this.x = p.x
    this.z = p.z
    track.project(p.x, p.z, this.frame)
    this.total = signedDistance(slot.distance, finish)
  }
  get laps() {
    return Math.max(0, Math.floor(this.gate / count))
  }
  get distance() {
    return Math.max(0, this.total - this.laps * track.length)
  }
  get nextCheckpoint() {
    return (((this.gate + 1) % count) + count) % count
  }
  accept(p: Pick<Pose, 'x' | 'z' | 'y'>) {
    const dx = p.x - this.x,
      dz = p.z - this.z
    if (!Number.isFinite(dx + dz + p.y) || dx * dx + dz * dz > maxTravel * maxTravel) return false
    const f = track.project(p.x, p.z, this.sample)
    if (Math.abs(f.offset) > track.halfWidth - 0.25 || Math.abs(p.y - f.offset * f.slope) > 1)
      return false
    const d = signedDistance(f.distance, this.frame.distance)
    if (Math.abs(d) > maxTravel * 1.4) return false
    const next = this.total + d
    const nextGate = (this.gate + 1) * stride
    if (next >= nextGate) {
      const address = track.plan.checkpoints[this.nextCheckpoint]!
      if (
        d <= 0 ||
        dx * f.tx + dz * f.tz <= 0 ||
        Math.abs(signedDistance(f.distance, address.distance)) > maxTravel * 1.4
      )
        return false
      this.gate++
    } else if (next < this.gate * stride) this.gate--
    this.total = next
    this.x = p.x
    this.z = p.z
    Object.assign(this.frame, f)
    return true
  }
  // Recovery cannot improve position, including when reversing behind the grid.
  recover(offset: number) {
    this.total = Math.min(
      this.total,
      this.gate < 0 ? signedDistance(this.slot.distance, finish) : this.gate * stride,
    )
    const address = { trackId: track.spec.id, distance: finish + this.total, offset }
    const point = track.position(address)
    this.x = point.x
    this.z = point.z
    track.project(point.x, point.z, this.frame)
    return address
  }
}
