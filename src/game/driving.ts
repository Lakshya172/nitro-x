import R from '@dimforge/rapier3d-compat'
import { vehicle as v } from '../config/vehicle'
import { dt } from './clock'
import { Motor, clamp } from './controller'
import { barriers } from './grounds'
import type { DriverInput } from './contracts'

let ready: Promise<void> | undefined
export function initPhysics() {
  return (ready ??= R.init())
}
export function pose() {
  return {
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    slip: 0,
    steer: 0,
    spin: 0,
    roll: 0,
    pitch: 0,
    braking: false,
  }
}
export type Pose = ReturnType<typeof pose>

const origin = { x: 0, y: v.halfHeight, z: 0 }
const zero = { x: 0, y: 0, z: 0 }
export class Driving {
  private readonly world = new R.World({ x: 0, y: -v.gravity, z: 0 })
  private readonly motor = new Motor()
  private readonly body: R.RigidBody
  readonly current = pose()
  readonly previous = pose()
  tick = 0
  disposed = false
  constructor() {
    this.world.timestep = dt
    this.world.createCollider(
      R.ColliderDesc.cuboid(300, 0.5, 500)
        .setTranslation(0, -0.5, -100)
        .setFriction(0)
        .setFrictionCombineRule(R.CoefficientCombineRule.Min),
    )
    for (const b of barriers) {
      this.world.createCollider(
        R.ColliderDesc.cuboid(b.width / 2, 0.75, b.length / 2)
          .setTranslation(b.x, 0.75, b.z)
          .setRotation({ x: 0, y: Math.sin(b.yaw / 2), z: 0, w: Math.cos(b.yaw / 2) })
          .setFriction(v.friction)
          .setRestitution(v.restitution),
      )
    }
    this.body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(0, v.halfHeight, 0)
        .enabledRotations(false, true, false)
        .setCcdEnabled(true)
        .setCanSleep(false),
    )
    this.world.createCollider(
      R.ColliderDesc.cuboid(v.halfWidth, v.halfHeight, v.halfLength)
        .setMass(v.mass)
        .setFriction(v.friction)
        .setRestitution(0),
      this.body,
    )
  }
  step(input: DriverInput) {
    if (this.disposed) throw Error('Driving world released')
    const p = this.current
    Object.assign(this.previous, p)
    p.steer = this.motor.apply(this.body, p.yaw, input)
    this.world.step()
    const q = this.body.rotation(),
      pos = this.body.translation(),
      vel = this.body.linvel()
    // Unwrap once here so interpolation remains continuous across full revolutions.
    const delta = 2 * Math.atan2(q.y, q.w) - p.yaw
    p.yaw += Math.atan2(Math.sin(delta), Math.cos(delta))
    p.x = pos.x
    p.z = pos.z
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw)
    p.speed = -sin * vel.x - cos * vel.z
    p.slip = cos * vel.x - sin * vel.z
    p.spin += (p.speed * dt) / v.wheelRadius
    p.braking = (input.brake > 0 && p.speed > -0.5) || (input.throttle > 0 && p.speed < -0.5)
    const response = 1 - Math.exp(-v.suspensionResponse * dt)
    p.roll += (v.rollTravel * clamp(p.slip / v.slipThreshold, -1, 1) - p.roll) * response
    p.pitch +=
      (v.pitchTravel * clamp((p.speed - this.previous.speed) / dt / v.deceleration, -1, 1) -
        p.pitch) *
      response
    this.tick++
  }
  reset() {
    this.body.setTranslation(origin, true)
    this.body.setRotation({ ...zero, w: 1 }, true)
    this.body.setLinvel(zero, true)
    this.body.setAngvel(zero, true)
    this.motor.steer = 0
    Object.assign(this.current, pose())
    Object.assign(this.previous, this.current)
    this.tick = 0
  }
  dispose() {
    if (!this.disposed) {
      this.world.free()
      this.disposed = true
    }
  }
}
