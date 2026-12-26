import * as T from 'three'
import { chase as c, vehicle } from '../config/vehicle'
import { clamp } from '../game/controller'
import { barriers, course } from '../game/grounds'

// Camera clearance uses the same stadium centreline as the collision shapes.
const blocks = barriers.filter((b) => b.kind === 'impact')
function clearance(x: number, z: number) {
  const radial = Math.hypot(x - course.radius, z - clamp(z, course.far, course.near))
  let margin = course.halfWidth - Math.abs(radial - course.radius)
  for (const block of blocks) {
    margin = Math.min(
      margin,
      Math.max(Math.abs(block.x - x) - block.width / 2, Math.abs(block.z - z) - block.length / 2),
    )
  }
  return margin
}
export class Chase {
  readonly camera = new T.PerspectiveCamera(c.baseFov, 1, 0.09, 1150)
  private focus = new T.Vector3()
  private eye = new T.Vector3()
  private aim = new T.Vector3()
  private yaw = 0
  private speed = 0
  private roll = 0
  private narrow = 0
  private direction = new T.Vector3()
  resize(aspect: number) {
    this.narrow = clamp(1 - aspect, 0, 0.6)
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
  }
  follow(target: T.Object3D, yaw: number, speed: number, steer: number, dt: number, snap: boolean) {
    const smooth = (rate: number) => (snap ? 1 : 1 - Math.exp(-rate * dt))
    this.speed += (Math.min(1, Math.abs(speed) / vehicle.topSpeed) - this.speed) * smooth(4)
    this.yaw += (yaw - this.yaw) * smooth(c.heading)
    this.roll += (steer * c.bank * this.speed - this.roll) * smooth(6)
    target.getWorldPosition(this.focus)
    const distance = c.distance + c.extension * this.speed + this.narrow * 4
    this.direction.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))
    this.eye.copy(this.focus).addScaledVector(this.direction, distance)
    this.eye.y = c.height + c.lift * this.speed + this.narrow * 1.4
    const camera = this.camera
    // Follow the moving reference frame. Only relative motion contributes to lag.
    camera.position.addScaledVector(this.direction, -speed * dt)
    camera.position.lerp(this.eye, smooth(c.follow))
    const margin = clearance(camera.position.x, camera.position.z)
    if (margin < 2.4) {
      const raise = 1 - T.MathUtils.smoothstep(margin, -1.4, 2.4)
      camera.position.y = Math.max(camera.position.y, this.eye.y + raise * 2.5)
    }
    this.focus.addScaledVector(this.direction, -c.lookAhead)
    this.focus.y = 0.72
    this.aim.addScaledVector(this.direction, -speed * dt).lerp(this.focus, smooth(c.aim))
    camera.lookAt(this.aim)
    camera.rotateZ(this.roll)
    camera.fov = c.baseFov + c.fovGain * this.speed + this.narrow * 16
    camera.updateProjectionMatrix()
  }
}
