import * as T from 'three'
import { chase as c, vehicle } from '../config/vehicle'
import { clamp } from '../game/controller'
import { angleDelta, emptyFrame, type Circuit } from '../game/grounds'

export interface CameraQuery {
  constrain?(eye: T.Vector3, pad: number): void
  clearance(x: number, z: number): number
  height(x: number, z: number): number
  bend(x: number, z: number, yaw: number, speed: number): number
}
export function roadQuery(track: Circuit): CameraQuery {
  const nearest = emptyFrame(),
    future = emptyFrame()
  return {
    constrain(eye, pad) {
      const f = track.project(eye.x, eye.z, nearest)
      const edge = track.halfWidth - pad
      const extra = f.offset - clamp(f.offset, -edge, edge)
      eye.x += extra * f.tz
      eye.z -= extra * f.tx
    },
    clearance(x, z) {
      return track.halfWidth - Math.abs(track.project(x, z, nearest).offset)
    },
    height(x, z) {
      const f = track.project(x, z, nearest)
      return f.offset * f.slope
    },
    bend(x, z, yaw, speed) {
      if (speed < 1) return 0
      const f = track.project(x, z, nearest)
      const heading = Math.atan2(-f.tx, -f.tz)
      const alignment = Math.cos(heading - yaw)
      if (alignment <= 0.4) return 0
      track.at(f.distance + c.lookAhead + speed * c.lookTime, future)
      return angleDelta(Math.atan2(-future.tx, -future.tz), heading) * alignment
    },
  }
}
const damp = (rate: number, dt: number, snap: boolean) => (snap ? 1 : 1 - Math.exp(-rate * dt))
export class Chase {
  readonly camera = new T.PerspectiveCamera(c.baseFov, 1, 0.09, 1050)
  private focus = new T.Vector3()
  private aim = new T.Vector3()
  private direction = new T.Vector3()
  private yaw = 0
  private speed = 0
  private roll = 0
  private narrow = 0
  private raise = 0
  private lead = 0
  private transition = 0
  private offset = new T.Vector3()
  constructor(
    private query?: CameraQuery,
    private reduced = false,
  ) {}
  resize(aspect: number) {
    this.narrow = clamp(1 - aspect, 0, 0.6)
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }
  reset() {
    this.transition = this.reduced ? 0 : c.resetLift
  }
  follow(
    target: T.Object3D,
    yaw: number,
    speed: number,
    steer: number,
    elapsed: number,
    snap: boolean,
  ) {
    const dt = Math.min(0.1, elapsed)
    this.speed +=
      (Math.min(1, Math.abs(speed) / vehicle.topSpeed) - this.speed) *
      damp(c.speedResponse, dt, snap)
    this.yaw += angleDelta(yaw, this.yaw) * damp(c.heading, dt, snap)
    const motion = this.reduced ? 0 : 1
    this.roll += (steer * c.bank * this.speed * motion - this.roll) * damp(c.rollResponse, dt, snap)
    target.getWorldPosition(this.focus)
    const prediction = this.query?.bend(this.focus.x, this.focus.z, yaw, speed) ?? 0
    this.lead += (prediction * c.prediction - this.lead) * damp(c.aim, dt, snap)
    this.transition *= Math.exp(-dt * c.speedResponse)
    const distance = c.distance + c.extension * this.speed + this.narrow * c.narrowExtra
    this.direction.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
    // Smooth the offset in the moving reference frame, never the absolute track position.
    this.direction.multiplyScalar(distance)
    this.offset.lerp(this.direction, damp(c.follow, dt, snap))
    const camera = this.camera
    camera.position.copy(this.focus).add(this.offset)
    const { x, z } = camera.position
    const margin = this.query?.clearance(x, z) ?? Infinity
    const obstacle = 1 - T.MathUtils.smoothstep(margin, -c.cameraPad, c.clearance)
    this.raise += (obstacle * c.wallLift - this.raise) * damp(c.clearanceResponse, dt, snap)
    if (margin < c.cameraPad) this.query?.constrain?.(camera.position, c.cameraPad)
    camera.position.y = Math.max(
      (this.query?.height(camera.position.x, camera.position.z) ?? 0) + c.clearance,
      this.focus.y +
        c.height +
        c.lift * this.speed +
        this.narrow * c.narrowLift +
        this.raise +
        this.transition,
    )
    // Pull the aim back toward the car as the wall shortens the camera arm.
    const reach = Math.hypot(camera.position.x - this.focus.x, camera.position.z - this.focus.z)
    const look = c.lookAhead * Math.min(1, reach / distance) ** 2
    this.aim
      .set(
        -Math.sin(this.yaw + this.lead) * look,
        c.aimHeight,
        -Math.cos(this.yaw + this.lead) * look,
      )
      .add(this.focus)
    camera.lookAt(this.aim)
    camera.rotateZ(this.roll)
    camera.fov = c.baseFov + c.fovGain * this.speed * motion + this.narrow * c.narrowFov
    camera.updateProjectionMatrix()
  }
}
