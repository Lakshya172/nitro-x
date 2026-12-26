import type { RigidBody } from '@dimforge/rapier3d-compat'
import { vehicle as v } from '../config/vehicle'
import { dt } from './clock'
import { tuning } from './contracts'
import type { DriverInput } from './contracts'

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
export function steeringLimit(speed: number) {
  return v.steering / (1 + v.speedSensitivity * speed * speed)
}

export class Motor {
  steer = 0
  private impulse = { x: 0, y: 0, z: 0 }
  private angular = { x: 0, y: 0, z: 0 }
  apply(body: RigidBody, yaw: number, input: DriverInput, boost = false) {
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    const vel = body.linvel()
    const speed = -sin * vel.x - cos * vel.z
    const lateral = cos * vel.x - sin * vel.z
    const demand = input.throttle - input.brake
    const braking = demand * speed < 0
    const power = braking
      ? v.deceleration
      : demand > 0
        ? v.acceleration * (boost ? 2.05 : 1)
        : v.reverseAcceleration
    const drive = power * demand * dt
    const loss = Math.min(Math.abs(speed), (v.rolling + v.drag * speed * speed) * dt)
    // Bleed excess speed smoothly on lift-off, including after a boost.
    const cap = boost
      ? v.topSpeed * tuning.nitro.speedMultiplier
      : Math.max(v.topSpeed, speed - 11 * dt)
    const next = clamp(speed + drive - Math.sign(speed) * loss, -v.reverseSpeed, cap)
    const response = input.steer ? v.steerResponse : v.returnResponse
    this.steer += (input.steer - this.steer) * (1 - Math.exp(-response * dt))
    const wheelAngle = this.steer * steeringLimit(speed)
    const limit = Math.min(v.yawLimit, v.turnAcceleration / Math.max(1, Math.abs(speed)))
    const yawRate = clamp((-Math.tan(wheelAngle) * speed) / v.wheelbase, -limit, limit)
    const current = clamp(body.angvel().y, -v.yawLimit, v.yawLimit)
    this.angular.y = current + (yawRate - current) * (1 - Math.exp(-v.yawResponse * dt))
    body.setAngvel(this.angular, true)
    // Tire impulse cancels slip over several ticks. Braking in a turn relaxes rear grip.
    const traction = v.grip * (braking && Math.abs(this.steer) > 0.35 ? v.slideGrip : 1)
    const correction = clamp(
      -lateral * (1 - Math.exp(-traction * dt)),
      -v.lateralLimit * dt,
      v.lateralLimit * dt,
    )
    this.impulse.x = v.mass * (cos * correction - sin * (next - speed))
    this.impulse.z = v.mass * (-sin * correction - cos * (next - speed))
    body.applyImpulse(this.impulse, true)
    return wheelAngle
  }
}
