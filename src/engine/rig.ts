import * as T from 'three'
import { buildPrototype } from './prototype'
import { Model } from './geometry'
import type { Pose } from '../game/driving'
import { vehicle } from '../config/vehicle'

function halo(shadow = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 1, 64, 64, 64)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(0.55, shadow ? '#fffffffa' : '#ffffff77')
  gradient.addColorStop(1, '#ffffff00')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}
function numberPlate() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#111519'
  ctx.fillRect(0, 0, 256, 64)
  ctx.font = 'italic 900 44px Arial'
  ctx.fillStyle = '#f5f5f5'
  ctx.fillText('NITRO', 23, 49)
  ctx.fillStyle = '#b5ff28'
  ctx.fillText('-X', 165, 49)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}
export function animateWheels(
  wheels: ReturnType<typeof buildPrototype>['wheels'],
  steer: number,
  spin: number,
) {
  for (const { pivot, front, rotor } of wheels) {
    pivot.rotation.y = front ? -steer : 0
    rotor.rotation.z = spin
  }
}
export function createRig(color: string) {
  const { car, paint, wheels, brakeLights, headlights } = buildPrototype(true)
  paint.color.set(color)
  headlights.color.setHex(0xe2faff)
  const root = new T.Group(),
    body = new T.Group(),
    target = new T.Object3D()
  body.rotation.y = -Math.PI / 2
  root.add(body, target)
  body.add(car)
  for (const { pivot } of wheels) body.add(pivot)
  const details = new Model()
  const black = new T.MeshStandardMaterial({ color: 0x11141a, roughness: 0.56 })
  const reflector = new T.MeshBasicMaterial({ color: 0xff4658 })
  for (const sign of [-1, 1]) {
    details.box(black, [0.05, 0.23, 0.88], [2.274, 0.685, 0.45 * sign])
    details.box(brakeLights, [0.025, 0.041, 0.8], [2.313, 0.727, 0.48 * sign])
    details.box(reflector, [0.026, 0.013, 0.75], [2.315, 0.723, 0.47 * sign])
    details.box(brakeLights, [0.025, 0.018, 0.65], [2.313, 0.65, 0.56 * sign])
    details.box(black, [0.054, 0.087, 0.83], [2.284, 0.475, 0.465 * sign])
    details.box(black, [0.11, 0.055, 0.13], [2.27, 0.64, 0])
    for (let i = 1; i <= 3; i++)
      details.box(black, [0.25, 0.138, 0.029], [2.252, 0.175, sign * i * 0.18])
  }
  details.box(brakeLights, [0.03, 0.029, 0.48], [2.29, 0.851, 0])
  for (let i = 0; i < 5; i++)
    details.box(black, [0.07, 0.02, 1.28], [1.1 + i * 0.122, 1.073 - i * 0.034, 0])
  car.add(details.finish())
  const plate = new T.Mesh(
    new T.PlaneGeometry(0.55, 0.139),
    new T.MeshBasicMaterial({ map: numberPlate() }),
  )
  plate.rotation.y = Math.PI / 2
  plate.position.set(2.318, 0.44, 0)
  car.add(plate)
  const glow = halo()
  const tail = new T.SpriteMaterial({
    map: glow,
    color: 0xff102c,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  for (const sign of [-1, 1]) {
    const light = new T.Sprite(tail)
    light.scale.set(1.52, 0.39, 1)
    light.position.set(2.38, 0.72, sign * 0.53)
    car.add(light)
  }
  const shadow = new T.Mesh(
    new T.PlaneGeometry(4.25, 7.6),
    new T.MeshBasicMaterial({
      map: halo(true),
      color: 0x010205,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.048
  root.add(shadow)
  const count = 30
  const points = new Float32Array(count * 3).fill(-100)
  const buffer = new T.BufferGeometry()
  const attribute = new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage)
  buffer.setAttribute('position', attribute)
  const dust = new T.Points(
    buffer,
    new T.PointsMaterial({
      map: glow,
      color: 0xc7c5c3,
      transparent: true,
      depthWrite: false,
      opacity: 0.18,
      size: 0.73,
    }),
  )
  dust.frustumCulled = false
  let particle = 0,
    age = 0
  function update(a: Pose, b: Pose, t: number, elapsed: number) {
    const mix = T.MathUtils.lerp
    root.position.set(mix(a.x, b.x, t), 0, mix(a.z, b.z, t))
    root.rotation.y = mix(a.yaw, b.yaw, t)
    const roll = mix(a.roll, b.roll, t),
      pitch = mix(a.pitch, b.pitch, t)
    car.rotation.x = roll
    car.rotation.z = -pitch
    car.position.y = Math.abs(roll) * 0.32 + Math.abs(pitch) * 0.4
    animateWheels(wheels, mix(a.steer, b.steer, t), mix(a.spin, b.spin, t))
    tail.opacity = b.braking ? 0.98 : 0.33
    brakeLights.color.setHex(b.braking ? 0xff3547 : 0xdb0827)

    age += elapsed
    if (age >= 1 / 60 - 1e-6) {
      age = 0
      const sliding = Math.abs(b.slip) > vehicle.slipThreshold || (b.braking && b.speed > 26)
      const side = (particle % 2 === 0 ? 1 : -1) * 0.9
      const sin = Math.sin(root.rotation.y),
        cos = Math.cos(root.rotation.y)
      attribute.setXYZ(
        particle,
        root.position.x + side * cos + 1.6 * sin,
        sliding ? 0.17 : -100,
        root.position.z - side * sin + 1.6 * cos,
      )
      particle = (particle + 1) % count
      attribute.needsUpdate = true
    }
  }
  return {
    root,
    target,
    dust,
    update,
    clear() {
      points.fill(-100)
      attribute.needsUpdate = true
    },
  }
}
