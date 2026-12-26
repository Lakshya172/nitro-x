import { beforeAll, expect, it } from 'vitest'
import { Driving, initPhysics, pose } from '../../src/game/driving'
import { TickClock } from '../../src/game/clock'
import { steeringLimit } from '../../src/game/controller'
import { DriverControls } from '../../src/controls/driver'
import { animateWheels } from '../../src/engine/rig'
import { buildPrototype } from '../../src/engine/prototype'
import { Chase } from '../../src/engine/chase'
import { Object3D } from 'three'
import { circuit } from '../../src/game/grounds'
import { vehicle } from '../../src/config/vehicle'

beforeAll(initPhysics)
const coast = { throttle: 0, steer: 0, brake: 0, nitro: false }
const gas = { ...coast, throttle: 1 }
const brake = { ...coast, brake: 1 }

function replay(hz: number) {
  const car = new Driving()
  const clock = new TickClock()
  function tick() {
    const n = car.tick
    car.step({
      ...gas,
      steer: n >= 60 && n < 76 ? 0.35 : n >= 78 && n < 94 ? -0.35 : 0,
      throttle: n < 350 ? 1 : 0,
      brake: n >= 350 && n < 475 ? 1 : 0,
    })
  }
  for (let i = 0; i <= 10 * hz; i++) clock.advance((i * 1000) / hz, tick)
  expect(car.tick).toBe(600)
  car.dispose()
  return car.current
}
it('replays 600 identical physics ticks independently of presentation cadence', () => {
  const reference = replay(60)
  expect(reference.z).toBeLessThan(-135)
  for (const rate of [30, 60, 90, 120]) expect(replay(rate)).toEqual(reference)
})
it('limits catch-up, freezes while paused and discards hidden time', () => {
  let count = 0
  const clock = new TickClock()
  const step = () => count++
  clock.advance(0, step)
  clock.advance(3000, step)
  expect(count).toBe(6)
  clock.pause()
  clock.advance(50000, step)
  clock.resume()
  clock.advance(60000, step)
  expect(count).toBe(6)
  clock.advance(60017, step)
  expect(count).toBe(7)
})
it('accelerates, brakes, reverses, resets and releases the world once', () => {
  const car = new Driving()
  for (let i = 0; i < 180; i++) car.step(gas)
  expect(car.current.speed).toBeGreaterThan(23)
  for (let i = 0; i < 80; i++) car.step(brake)
  expect(car.current.speed).toBeGreaterThan(0)
  expect(car.current.speed).toBeLessThan(7)
  expect(car.current.braking).toBe(true)
  for (let i = 0; i < 200; i++) car.step(brake)
  expect(car.current.speed).toBeCloseTo(-vehicle.reverseSpeed, 2)
  car.reset()
  expect(car.previous).toEqual(pose())
  expect(car.current).toEqual(pose())
  car.step(coast)
  expect(car.current.speed).toBeCloseTo(0)
  car.dispose()
  car.dispose()
  expect(() => car.step(gas)).toThrow('released')
})
it('turns progressively to either side and reduces steering lock at speed', () => {
  expect(steeringLimit(50)).toBeLessThan(steeringLimit(10) / 3)
  const car = new Driving()
  for (const sign of [-1, 1]) {
    car.reset()
    car.step({ ...gas, steer: sign })
    expect(Math.abs(car.current.steer)).toBeLessThan(0.1)
    for (let i = 0; i < 82; i++) car.step({ ...gas, steer: sign })
    expect(sign * car.current.x).toBeGreaterThan(1)
    expect(sign * car.current.yaw).toBeLessThan(-0.4)
  }
  car.dispose()
})
it('deflects along the curved outer barrier under full power without tunnelling', () => {
  const car = new Driving()
  let peak = 0,
    closest = 0
  for (let i = 0; i < 750; i++) {
    car.step(gas)
    peak = Math.max(peak, car.current.speed)
    closest = Math.max(closest, Math.abs(circuit.project(car.current.x, car.current.z).offset))
    expect(Math.abs(circuit.project(car.current.x, car.current.z).offset)).toBeLessThan(
      circuit.halfWidth,
    )
  }
  expect(peak).toBeGreaterThan(50)
  expect(closest).toBeGreaterThan(circuit.halfWidth - 1.3)
  expect(car.current.yaw).toBeLessThan(-0.3)
  expect(car.current.z).toBeLessThan(-324)
  car.dispose()
})
it('tracks independent keyboard aliases, reserved nitro and cancelled touches', () => {
  const controls = new DriverControls(),
    sample = { ...coast }
  controls.key('KeyW', true)
  controls.key('ArrowUp', true)
  controls.key('KeyW', false)
  controls.key('KeyA', true)
  controls.key('Space', true)
  controls.sample(sample)
  expect(sample).toEqual({ ...gas, steer: -1, nitro: true })
  controls.reset()
  controls.pointer(3, 'accelerate')
  controls.pointer(7, 'right')
  controls.sample(sample)
  expect(sample).toEqual({ ...gas, steer: 1 })
  controls.pointer(7)
  controls.sample(sample)
  expect(sample).toEqual(gas)
  controls.dispose()
  controls.sample(sample)
  expect(sample).toEqual(coast)
})

it('animates four independent rotors with steering on the front axle only', () => {
  const { wheels } = buildPrototype(true)
  expect(new Set(wheels.map((w) => w.rotor)).size).toBe(4)
  expect(wheels.filter((w) => w.front)).toHaveLength(2)
  animateWheels(wheels, 0.21, 1.4)
  for (const { front, pivot, rotor } of wheels) {
    expect(rotor.parent).toBe(pivot)
    expect(pivot.rotation.y).toBe(front ? -0.21 : 0)
    expect(rotor.rotation.z).toBeCloseTo(1.4)
  }
  animateWheels(wheels, -0.19, -1)
  expect(wheels.every((w) => w.rotor.rotation.z === -1)).toBe(true)
})
it('preserves chase orientation in reverse and resets camera lag explicitly', () => {
  const follow = new Chase()
  const target = new Object3D()
  follow.follow(target, 0, 0, 0, 0, true)
  const home = follow.camera.position.clone()
  target.position.z = 3
  follow.follow(target, 0, -10, 0, 1 / 60, false)
  expect(follow.camera.position.z).toBeGreaterThan(target.position.z)
  target.position.z = 0
  follow.follow(target, 0, 0, 0, 0, true)
  expect(follow.camera.position.toArray()).toEqual(home.toArray())
})
