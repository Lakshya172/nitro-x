import { it, expect, beforeAll } from 'vitest'
import { circuit as track, angleDelta, deck } from '../../src/game/grounds'
import { Driving, initPhysics } from '../../src/game/driving'
import { Chase, roadQuery } from '../../src/engine/chase'
import { Object3D } from 'three'
import { clamp, steeringLimit } from '../../src/game/controller'
import { vehicle } from '../../src/config/vehicle'

beforeAll(initPhysics)
it('closes the seam and maintains arc spacing, tangent and bank', () => {
  expect(track.at(track.length)).toEqual(track.at(0))
  const a = track.at(-0.01),
    b = track.at(0.01)
  expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(0.02, 4)
  expect(a.tx).toBeCloseTo(b.tx, 4)
  let maxError = 0,
    maxBank = 0,
    maxCurvature = 0
  for (const f of track.frames) {
    const next = track.at(f.distance + track.spacing)
    maxError = Math.max(maxError, Math.abs(Math.hypot(f.x - next.x, f.z - next.z) - track.spacing))
    maxBank = Math.max(maxBank, Math.abs(f.slope))
    maxCurvature = Math.max(maxCurvature, Math.abs(f.curvature))
  }
  expect(maxError).toBeLessThan(0.003)
  expect(maxCurvature).toBeLessThan(1 / 45)
  expect(maxBank).toBeLessThan(0.048)
  expect(maxBank).toBeGreaterThan(0.035)
})
it('uses the same continuous edge vertices for physical walls and visible deck', () => {
  const { road, left, right } = deck
  let deviation = 0
  for (let i = 0; i <= track.frames.length; i++) {
    for (const side of [0, 1]) {
      const j = i * 6 + side * 3,
        wall = side ? right : left
      for (const axis of [0, 2])
        deviation = Math.max(
          deviation,
          Math.abs(road.positions[j + axis]! - wall.positions[i * 6 + axis]!),
        )
      const p = track.project(road.positions[j]!, road.positions[j + 2]!)
      deviation = Math.max(
        deviation,
        Math.abs(Math.abs(p.offset) - track.halfWidth),
        Math.abs(p.slope * p.offset - road.positions[j + 1]!),
      )
    }
  }
  expect(deviation).toBeLessThan(0.01)
  for (const strip of Object.values(deck)) {
    expect(strip.positions.slice(0, 6)).toEqual(strip.positions.slice(-6))
    expect(strip.uv.at(-1)! % 1).toBe(0)
  }
  const grid = track.plan.grid
  expect(grid.length).toBe(4)
  for (const p of grid) {
    expect(Math.abs(p.offset) + vehicle.halfWidth).toBeLessThan(track.halfWidth)
    const f = track.position(p)
    for (const q of grid)
      if (p !== q) {
        const g = track.position(q)
        expect(Math.hypot(f.x - g.x, f.z - g.z)).toBeGreaterThan(2 * vehicle.halfLength)
      }
  }
})
it('maintains speed across the road triangles and stops normal impacts', () => {
  const car = new Driving()
  let error = 0
  for (let i = 0; i < 475; i++) {
    car.step({ throttle: 1, steer: 0, brake: 0, nitro: false })
    error = Math.max(error, Math.abs(car.current.speed / 60 - (car.previous.z - car.current.z)))
  }
  expect(error).toBeLessThan(0.004)
  car.reset()
  let loss = 0
  for (let i = 0; i < 250; i++) {
    car.step({ throttle: 1, steer: i > 50 ? 1 : 0, brake: 0, nitro: false })
    loss = Math.max(loss, car.previous.speed - car.current.speed)
  }
  expect(loss).toBeGreaterThan(6)
  car.dispose()
})
it('crosses ±π via the short arc and raises the eye near obstructions', () => {
  const target = new Object3D()
  const follow = new Chase(roadQuery(track))
  follow.follow(target, Math.PI - 0.02, 0, 0, 0, true)
  for (let i = 0; i < 25; i++) follow.follow(target, -Math.PI + 0.02, 0, 0, 1 / 60, false)
  expect(follow.camera.position.z).toBeLessThan(-6)
  target.position.x = 10
  follow.follow(target, Math.PI / 2, 0, 0, 0, true)
  expect(follow.camera.position.y).toBeGreaterThan(4)
  expect(follow.camera.position.x).toBeLessThan(track.halfWidth - 0.6)
  follow.camera.updateMatrixWorld()
  expect(Math.abs(target.position.clone().project(follow.camera).y)).toBeLessThan(0.8)
})
it('traverses two complete laps through Rapier with tick-indexed test inputs', () => {
  const car = new Driving(),
    target = new Object3D(),
    chase = new Chase(roadQuery(track))
  let progress = 0,
    last = 0,
    maxOffset = 0,
    maxGroundError = 0,
    minMargin = Infinity
  for (let i = 0; i < 13000 && progress < track.length * 2; i++) {
    const p = car.current
    const f = track.project(p.x, p.z)
    const ahead = track.at(f.distance + 15)
    const error = angleDelta(Math.atan2(p.x - ahead.x, p.z - ahead.z), p.yaw)
    const steer = clamp(
      -Math.atan((2 * vehicle.wheelbase * Math.sin(error)) / 15) / steeringLimit(p.speed),
      -1,
      1,
    )
    car.step({ throttle: clamp((25 - p.speed) * 0.6, 0, 1), brake: 0, steer, nitro: false })
    const delta = f.distance - last
    progress += delta < -track.length / 2 ? delta + track.length : delta
    last = f.distance
    maxOffset = Math.max(maxOffset, Math.abs(f.offset))
    maxGroundError = Math.max(maxGroundError, Math.abs(f.slope * f.offset - p.y))
    target.position.set(p.x, p.y, p.z)
    chase.follow(target, p.yaw, p.speed, steer, 1 / 60, i === 0)
    const eye = chase.camera.position
    minMargin = Math.min(minMargin, track.halfWidth - Math.abs(track.project(eye.x, eye.z).offset))
  }
  car.dispose()
  expect(progress).toBeGreaterThanOrEqual(track.length * 2)
  expect(maxOffset).toBeLessThan(4)
  expect(maxGroundError).toBeLessThan(0.09)
  expect(minMargin).toBeGreaterThan(4)
})
