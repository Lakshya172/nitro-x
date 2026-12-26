import type Rapier from '@dimforge/rapier3d-compat'
import { vehicle as v } from '../config/vehicle'
import { dt } from './clock'
import { Motor, clamp } from './controller'
import { angleDelta, deck } from './grounds'
import type { DriverInput } from './contracts'

let R: typeof Rapier
let ready: Promise<void> | undefined
export function initPhysics() {
  return (ready ??= import('@dimforge/rapier3d-compat')
    .then(async (module) => {
      R = module.default
      await R.init()
    })
    .catch((error) => {
      ready = undefined
      throw error
    }))
}
export function pose() {
  return {
    x: 0,
    z: 0,
    y: 0,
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
  private readonly body: Rapier.RigidBody
  readonly current = pose()
  readonly previous = pose()
  tick = 0
  disposed = false
  constructor() {
    this.world.timestep = dt
    // Upper 16 bits are membership, lower 16 are the mask. Feet touch only
    // the deck (1↔2) and the rounded body touches only the walls (4↔8).
    for (const surface of [deck.road, deck.left, deck.right]) {
      const vertices = surface.positions.slice(0, -6)
      const indices = surface.indices.map((i) => i % (vertices.length / 3))
      const collider = R.ColliderDesc.trimesh(vertices, indices, R.TriMeshFlags.FIX_INTERNAL_EDGES)
      if (surface === deck.road)
        collider
          .setCollisionGroups(0x00010002)
          .setFriction(0)
          .setFrictionCombineRule(R.CoefficientCombineRule.Min)
      else
        collider
          .setCollisionGroups(0x00040008)
          .setFriction(v.friction)
          .setRestitution(v.restitution)
      this.world.createCollider(collider)
    }
    this.body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(0, v.halfHeight, 0)
        .enabledRotations(false, true, false)
        .setCcdEnabled(true)
        .setCanSleep(false),
    )
    this.world.createCollider(
      R.ColliderDesc.capsule(v.halfLength - v.halfWidth, v.halfWidth)
        .setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })
        .setMass(v.mass)
        .setCollisionGroups(0x00080004)
        .setFriction(v.friction)
        .setRestitution(0),
      this.body,
    )
    for (const x of [-0.9, 0.9])
      for (const z of [-v.wheelbase / 2, v.wheelbase / 2])
        this.world.createCollider(
          R.ColliderDesc.ball(v.wheelRadius)
            .setTranslation(x, v.wheelRadius - v.halfHeight, z)
            .setMass(0)
            .setFriction(0)
            .setCollisionGroups(0x00020001),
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
    p.yaw += angleDelta(2 * Math.atan2(q.y, q.w), p.yaw)
    p.y = pos.y - v.halfHeight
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
