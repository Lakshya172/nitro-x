import { vehicle } from '../config/vehicle'
import { clamp, steeringLimit } from './controller'
import { angleDelta, circuit as track, emptyFrame } from './grounds'
import type { Difficulty, DriverInput } from './contracts'
import type { Racer } from './race'
import { signedDistance } from './progress'

const profiles = {
  Easy: { max: 37, grip: 9, brake: 6, look: 12, lead: 0.41, boost: 0.55 },
  Medium: { max: 49, grip: 13, brake: 8, look: 10, lead: 0.38, boost: 0.38 },
  Hard: { max: 60, grip: 16, brake: 10, look: 8, lead: 0.35, boost: 0.24 },
}
export class Pilot {
  private future = emptyFrame()
  private lane = 0
  private pass = 0
  private stuck = 0
  private planSpeed = 0
  private straight = false
  private intent = 0
  constructor(
    private level: Difficulty,
    private index: number,
  ) {}
  get needsRecovery() {
    return this.stuck > 180
  }
  clear() {
    this.stuck = this.lane = this.pass = this.intent = 0
  }
  drive(self: Racer, field: readonly Racer[], tick: number, input: DriverInput) {
    const tuning = profiles[this.level]
    const p = self.car.current
    const f = self.progress.frame
    const speed = Math.max(0, p.speed)
    const ahead = tuning.look + speed * tuning.lead
    // Stagger the more expensive speed plan. Check traffic every tick.
    if (tick === 0 || (tick + this.index) % 4 === 0) {
      let target = tuning.max,
        peak = 0
      for (let s = 0; s <= 180; s += 9) {
        const k = Math.abs(track.at(f.distance + s, this.future).curvature)
        const cap = Math.sqrt(
          tuning.grip / Math.max(0.0001, k) + 2 * tuning.brake * Math.max(0, s - ahead),
        )
        target = Math.min(target, cap)
        if (s < 105) peak = Math.max(peak, k)
      }
      this.planSpeed = target
      this.straight = peak < 0.0035
    }
    let target = this.planSpeed
    let nearest = Infinity,
      blocker = 0
    let left = true,
      right = true
    for (const other of field) {
      if (other === self) continue
      const rival = other.progress.frame
      const gap = signedDistance(rival.distance, f.distance),
        side = rival.offset - f.offset
      if (gap > -6 && gap < 14 && Math.abs(side) < 6) {
        if (side < 0) left = false
        else right = false
      }
      if (gap > 0 && gap < Math.max(16, speed * 0.86) && gap < nearest && Math.abs(side) < 3.4) {
        nearest = gap
        blocker = rival.offset
      }
    }
    if (tick < 145) {
      this.lane = f.offset
      this.intent = f.offset
    }
    if (nearest < Infinity) {
      const goLeft = left && blocker > -5,
        goRight = right && blocker < 5
      if (goLeft || goRight) {
        this.intent = blocker + (goLeft && (!goRight || blocker >= 0) ? -4.4 : 4.4)
        this.pass = 65
      }
      if (nearest < 8 || (!goLeft && !goRight)) target = Math.min(target, speed * 0.7)
    }
    if (this.pass > 0) this.pass--
    else if (tick >= 145) {
      // Set up wide, turn in toward the apex. Easy drivers sometimes run wide.
      const k = track.at(f.distance + ahead, this.future).curvature
      this.intent = clamp(-k * 250, -2, 2) + (this.index - 2) * 2.25
      if (this.level === 'Easy')
        this.intent +=
          Math.sin(tick * 0.019 + this.index) * 1.45 +
          ((tick + this.index * 117) % 900 < 74 ? 2.5 : 0)
      if ((!left && this.intent < f.offset) || (!right && this.intent > f.offset))
        this.intent = f.offset
    }
    this.lane += clamp(this.intent - this.lane, -0.09, 0.09)
    const aim = track.at(f.distance + ahead, this.future)
    const error = angleDelta(
      Math.atan2(p.x - aim.x + aim.tz * this.lane, p.z - aim.z - aim.tx * this.lane),
      p.yaw,
    )
    const delta = -Math.atan((2 * vehicle.wheelbase * Math.sin(error)) / ahead)
    input.steer = clamp(delta / steeringLimit(speed), -1, 1)
    if (Math.abs(error) > 0.65) target = Math.min(14, target)
    input.throttle = clamp((target - speed) * 0.52, 0, 1)
    input.brake = clamp((speed - target - 1) * 0.34, 0, 1)
    input.nitro =
      this.straight &&
      (nearest > 20 || (tick < 150 && nearest > 8 && this.level === 'Hard')) &&
      speed > 16 &&
      speed < target - 1 &&
      Math.abs(error) < 0.14 &&
      (self.boost || self.charge >= tuning.boost)
    this.stuck = tick > 120 && (speed < 2 || Math.abs(error) > 1.8) ? this.stuck + 1 : 0
  }
}
