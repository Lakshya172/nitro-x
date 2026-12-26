import { beforeAll, expect, it } from 'vitest'
import { Fleet, initPhysics } from '../../src/game/driving'
import { Race, compare } from '../../src/game/race'
import { Progress } from '../../src/game/progress'
import { circuit as track } from '../../src/game/grounds'
import { tuning, type SoloSettings } from '../../src/game/contracts'
import { vehicle } from '../../src/config/vehicle'

beforeAll(initPhysics)
const idle = { throttle: 0, steer: 0, brake: 0, nitro: false }
const gas = { ...idle, throttle: 1 }
const boost = { ...gas, nitro: true }
const base: SoloSettings = {
  trackId: track.spec.id,
  minutes: 1,
  difficulty: 'Hard',
  racers: 4,
  mode: 'solo',
}
function run(r: Race, ticks: number, input = idle) {
  for (let i = 0; i < ticks; i++) r.step(input)
}
it('locks four separate bodies until GO and replays fixed commands deterministically', () => {
  function replay() {
    const r = new Race(base)
    expect(new Set(r.racers.map((r) => r.car.id)).size).toBe(4)
    const start = r.racers.map((x) => ({ ...x.car.current }))
    run(r, 179, boost)
    expect(r.phase).toBe('countdown')
    expect(r.racers.map((x) => x.car.current)).toEqual(start)
    expect(r.player.charge).toBe(0.3)
    r.step(boost)
    expect(r.phase).toBe('racing')
    expect(r.remaining).toBe(3600)
    expect(r.fleet.tick).toBe(0)
    run(r, 150, gas)
    const poses = r.racers.map((x) => x.car.current)
    expect(poses.every((p) => p.speed > 15 && Math.abs(p.y) < 0.05)).toBe(true)
    r.dispose()
    return poses
  }
  expect(replay()).toEqual(replay())
})
it('transfers momentum to a stationary front car through the shared collision world', () => {
  const fleet = new Fleet([track.plan.grid[2], track.plan.grid[0]])
  const inputs = [gas, idle]
  for (let i = 0; i < 100; i++) fleet.advance(inputs)
  const [rear, front] = fleet.cars
  expect(front!.current.speed).toBeGreaterThan(2)
  expect(front!.current.z).toBeLessThan(-4)
  expect(rear!.current.z - front!.current.z).toBeGreaterThan(4)
  fleet.dispose()
  fleet.dispose()
  expect(fleet.disposed).toBe(true)
})
it('freezes countdown, bodies, pickups, boost and timer then resumes on one tick', () => {
  const r = new Race(base)
  r.pause(true)
  run(r, 400, gas)
  expect(r.tick).toBe(0)
  r.pause(false)
  run(r, 205, boost)
  r.pickups[0]!.readyAt = 300
  const snapshot = () =>
    JSON.stringify([
      r.tick,
      r.remaining,
      r.racers.map((x) => [x.car.current, x.charge, x.progress.total]),
      r.pickups,
    ])
  const before = snapshot()
  r.pause(true)
  run(r, 600, boost)
  r.recover(r.player)
  expect(snapshot()).toBe(before)
  r.pause(false)
  r.step(idle)
  expect(r.fleet.tick).toBe(26)
  expect(r.player.boost).toBe(false)
  r.dispose()
})
it.each([1, 3, 5, 10] as const)(
  'expires exactly at %i minutes and freezes valid standings',
  (minutes) => {
    const r = new Race({ ...base, minutes, racers: 2 })
    run(r, 180 + minutes * 3600 - 1)
    expect(r.remaining).toBe(1)
    expect(r.results).toBeUndefined()
    r.step(idle)
    expect(r.remaining).toBe(0)
    const rows = r.results!
    expect(rows.map((x) => x.id)).toEqual(['bot-1', 'player'])
    expect(rows[0]!.laps).toBeGreaterThanOrEqual(minutes)
    expect(rows[0]!.total).toBeCloseTo(rows[0]!.laps * track.length + rows[0]!.distance)
    run(r, 60, boost)
    expect(r.results).toBe(rows)
    expect(Object.isFrozen(rows[0])).toBe(true)
    expect(r.fleet.tick).toBe(minutes * 3600)
    r.dispose()
  },
  60000,
)
it('rejects skips, off-corridor travel and reversed finish gains and validates all ordered gates', () => {
  const slot = track.plan.grid[0]!
  const progress = new Progress(slot)
  const at = (distance: number, offset = slot.offset) =>
    track.position({ ...slot, distance, offset })
  expect(progress.accept(at(180))).toBe(false)
  expect(progress.accept(at(4, 12))).toBe(false)
  expect(progress.accept({ ...at(4), y: 8 })).toBe(false)
  const gates: number[] = []
  for (let d = 4; d < track.length + 15; d++) {
    const gate = progress.nextCheckpoint
    if (!progress.accept(at(d))) throw Error('bad sample at ' + d)
    if (gate !== progress.nextCheckpoint) gates.push(gate)
  }
  expect(gates).toEqual([...track.plan.checkpoints.map((_, i) => i), 0])
  expect(progress.laps).toBe(1)
  for (let d = 14; d >= 9; d--) expect(progress.accept(at(d))).toBe(true)
  expect(progress.laps).toBe(0)
  for (let d = 10; d <= 15; d++) progress.accept(at(d))
  expect(progress.laps).toBe(1)
  expect(progress.accept(at(160))).toBe(false)
  expect(progress.nextCheckpoint).toBe(1)
})
it('consumes partial and full tanks and boosts the same motor without exceeding the limit', () => {
  const r = new Race(base)
  const p = r.player
  for (let i = 0; i < 72; i++) p.activate(boost)
  expect(p.charge).toBe(0)
  p.activate(boost)
  expect(p.boost).toBe(false)
  p.charge = 1
  for (let i = 0; i < 239; i++) p.activate(boost)
  expect(p.charge).toBeGreaterThan(0)
  p.activate(boost)
  expect(p.charge).toBe(0)
  r.dispose()
  const f = new Fleet()
  f.cars[0]!.body.setLinvel({ x: 0, y: 0, z: -vehicle.topSpeed }, true)
  for (let i = 0; i < 160; i++) f.advance([boost], [true])
  const velocity = f.cars[0]!.current.speed
  expect(velocity).toBeGreaterThan(vehicle.topSpeed * 1.25)
  expect(velocity).toBeLessThanOrEqual(vehicle.topSpeed * 1.35 + 0.01)
  f.advance([gas])
  expect(f.cars[0]!.current.speed).toBeGreaterThan(velocity - 1)
  f.dispose()
})
it('arbitrates a pickup once per contact, caps charge and respawns by simulation tick', () => {
  const r = new Race(base),
    p = r.player,
    item = r.pickups[0]!
  item.visit(p, 1)
  expect(p.charge).toBe(0.3)
  function move(d: number) {
    const point = track.position({ ...item.at, distance: d })
    Object.assign(p.car.current, point)
    track.project(point.x, point.z, p.progress.frame)
  }
  move(item.at.distance)
  item.visit(p, 5)
  expect(p.charge).toBeCloseTo(0.65)
  const ready = 5 + tuning.nitro.respawnSeconds * 60
  expect(item.readyAt).toBe(ready)
  item.visit(p, ready)
  expect(p.pickups).toBe(1)
  move(70)
  item.visit(p, ready)
  move(86)
  p.charge = 0.94
  item.visit(p, ready + 1)
  expect(p.charge).toBe(1)
  expect(p.pickups).toBe(2)
  r.dispose()
})
it('plans a passing lane around traffic, slows for bends and scales pace with difficulty', () => {
  const distances: number[] = []
  for (const difficulty of ['Easy', 'Medium', 'Hard'] as const) {
    const r = new Race({ ...base, difficulty })
    const b = r.racers[3]!
    const rival = r.racers[2]!
    expect(compare(b, r.player)).toBeGreaterThan(0)
    let passed = false,
      braking = false,
      used = false,
      avoided = false
    for (let i = 0; i < 3780; i++) {
      r.step(idle)
      if (b.progress.total > rival.progress.total + 2) passed = true
      if (Math.abs(b.progress.frame.offset - rival.progress.frame.offset) > 3) avoided = true
      if (b.car.current.braking && b.progress.total > 280) braking = true
      used ||= b.boost
    }
    expect(braking).toBe(true)
    expect(avoided).toBe(true)
    if (difficulty === 'Hard') expect(used).toBe(true)
    if (difficulty === 'Medium') expect(passed).toBe(true)
    expect(b.recoveries).toBe(0)
    distances.push(b.progress.total)
    r.dispose()
  }
  expect(distances[2]!).toBeGreaterThan(distances[1]!)
  expect(distances[1]!).toBeGreaterThan(distances[0]!)
}, 30000)
it('recovers invalid motion without awarding progress and starts ten clean rematches', () => {
  for (let i = 0; i <= 10; i++) {
    const r = new Race({ ...base, racers: 3 })
    expect(r.racers.every((x) => x.charge === 0.3 && x.progress.laps === 0)).toBe(true)
    expect(r.pickups.every((p) => p.readyAt === 0)).toBe(true)
    expect(r.tick).toBe(0)
    run(r, 180)
    const opponent = r.racers[1]!
    const start = opponent.progress.total
    opponent.car.body.setTranslation({ x: 230, y: 5, z: 119 }, true)
    r.step(gas)
    expect(opponent.recoveries).toBe(1)
    expect(opponent.progress.total).toBeLessThanOrEqual(start)
    run(r, 3599, gas)
    expect(r.results).toHaveLength(3)
    r.dispose()
    expect(r.fleet.disposed).toBe(true)
  }
}, 90000)
it('gives a held boost only to cars requesting it and collects a reachable token on the straight', () => {
  const r = new Race({ ...base, racers: 2 })
  const other = r.racers[1]!
  const remote = new Map([[other.car.id, { ...gas, steer: 0.44 }]])
  for (let i = 0; i < 180 + 300; i++) {
    r.step(i < 180 + 60 ? boost : gas, remote)
    if (r.player.pickups) break
  }
  expect(r.player.pickups).toBe(1)
  expect(r.player.charge).toBeCloseTo(0.4)
  expect(r.pickups[0]!.readyAt).toBeGreaterThan(r.fleet.tick)
  expect(other.boost).toBe(false)
  r.dispose()
})
it('holds index order on exact ties and rejects a configuration outside the solo rules', () => {
  const r = new Race(base)
  expect(r.order.map((x) => x.car.id)).toEqual(['bot-1', 'bot-2', 'player', 'bot-3'])
  expect(() => new Race({ ...base, trackId: 'unknown' })).toThrow('Invalid race configuration')
  r.dispose()
})
