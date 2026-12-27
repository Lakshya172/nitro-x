import { Peer } from '../../src/multiplayer/peer'
import { beforeAll, expect, it } from 'vitest'
import { Fleet, initPhysics } from '../../src/game/driving'
import { circuit } from '../../src/game/grounds'
import { Race } from '../../src/game/race'
import type { PrivateSettings } from '../../src/game/contracts'
import {
  alphabet,
  canStart,
  expired,
  newCode,
  neutral,
  normalize,
  reserve,
  seats,
  type Meta,
  type Players,
  type Transport,
} from '../../src/multiplayer/contracts'
import {
  Commands,
  decodeState,
  encodeInput,
  encodeState,
  NetworkClock,
  SnapshotBuffer,
} from '../../src/multiplayer/protocol'
import { Round, StartGate } from '../../src/multiplayer/round'
import { Replica } from '../../src/multiplayer/replica'

beforeAll(async () => {
  await initPhysics()
})
const settings: PrivateSettings = {
  minutes: 1,
  racers: 4,
  mode: 'private',
  trackId: circuit.spec.id,
  drivers: seats.map((id) => ({ id, name: id, paint: '#ffffff' })),
}
const boost = { ...neutral(), throttle: 1, nitro: true }
const commands = seats.map((_, i) => new Commands(8, i))
const frame = (r: Race) => decodeState(encodeState(r, 8, commands), 8, 4, 3600)!

it('normalizes codes, retries collisions with a bound and expires stale leases', async () => {
  expect(alphabet.length).toBe(32)
  for (let i = 0; i < 32; i++) expect(normalize(newCode())).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  expect(normalize('  xyZ-2 34 ')).toBe('XYZ234')
  for (const code of ['0O1IAB', 'ABC', 'ABC!23', 'AB1234', 'abcdefg'])
    expect(() => normalize(code)).toThrow()
  let n = 0
  expect((await reserve(async () => ++n === 3)).length).toBe(6)
  await expect(reserve(async () => false)).rejects.toThrow(/unique/)
  const m = { beat: 1000, expires: 50000 } as Meta
  expect(expired(m, 45999)).toBe(false)
  expect(expired(m, 46000)).toBe(true)
  expect(expired({ ...m, beat: 49000 }, 50000)).toBe(true)
})
it('requires connected, ready seats and a single acknowledgement per guest for the exact plan', () => {
  const p = { uid: 'a', name: 'a', ready: true, paint: 0, pulse: 100, epoch: 8 }
  const list: Players = { s0: p }
  expect(canStart(list, () => true, 100)).toBe(false)
  list.s3 = { ...p, uid: 'b' }
  expect(canStart(list, (s) => s !== 's3', 100)).toBe(false)
  expect(canStart(list, () => true, 100)).toBe(true)
  list.s3.ready = false
  expect(canStart(list, () => true, 100)).toBe(false)
  const gate = new StartGate(2)
  gate.loaded.add(1)
  expect(gate.plan(200)).toBe(false)
  gate.loaded.add(2)
  expect(gate.plan(200)).toBe(true)
  expect(gate.plan(250)).toBe(false)
  expect(gate.confirm(1, 2200, 300)).toBe(false)
  expect(gate.confirm(1, 2200, 310)).toBe(false)
  expect(gate.confirm(2, 2199, 320)).toBe(false)
  expect(gate.confirm(2, 2200, 330)).toBe(true)
  expect(gate.confirm(2, 2200, 340)).toBe(false)
  const clock = new NetworkClock()
  expect(clock.synchronized).toBe(false)
  clock.sample(50, 500, 150)
  expect(clock.synchronized).toBe(true)
  clock.sample(50, 800, 350)
  expect(clock.offset).toBe(400)
})
it('rejects out of bounds, replayed, cross-seat, stale and future inputs and neutralizes loss', () => {
  const c = new Commands(8, 1)
  const good = encodeInput(8, 1, 1, 45, boost)
  expect(c.accept(good, 45)).toBe(true)
  expect(c.sample(60)).toEqual(boost)
  for (const packet of [
    good,
    new ArrayBuffer(5000),
    encodeInput(7, 1, 2, 45, boost),
    encodeInput(8, 2, 2, 45, boost),
    encodeInput(8, 1, 5000, 45, boost),
    encodeInput(8, 1, 2, 70, boost),
    ...[{ steer: NaN }, { brake: Infinity }, { throttle: -1 }, { steer: 1.01 }].map((change) =>
      encodeInput(8, 1, 2, 45, { ...boost, ...change }),
    ),
  ])
    expect(c.accept(packet, 45)).toBe(false)
  expect(c.accept(encodeInput(8, 1, 2, 45, boost), 106)).toBe(false)
  expect(c.sample(61)).toEqual(neutral())
})
it('validates frame bounds and phase, interpolates without extrapolation and rejects reordering', () => {
  const r = new Race(settings)
  const data = encodeState(r, 8, commands)
  expect(data.byteLength).toBe(348)
  expect(decodeState(data, 9, 4, 3600)).toBeUndefined()
  expect(decodeState(data.slice(0, 340), 8, 4, 3600)).toBeUndefined()
  for (const index of [0, 2, 3, 4, 5, 6, 7, 9, 19, 24, 25]) {
    const bytes = data.slice(0)
    new Uint32Array(bytes)[index] = 0xffffffff
    expect(decodeState(bytes, 8, 4, 3600)).toBeUndefined()
  }
  const buffer = new SnapshotBuffer()
  const a = frame(r)
  r.tick = 6
  r.player.car.current.x += 6
  const b = frame(r)
  buffer.push(a)
  buffer.push(b)
  expect(buffer.push(a)).toBe(false)
  const out = { ...a.cars[0]!.pose }
  buffer.sample(0, 8, out)
  expect(out.x).toBeCloseTo(a.cars[0]!.pose.x + 3)
  buffer.sample(0, 90, out)
  expect(out.x).toBe(b.cars[0]!.pose.x)
  r.dispose()
})
it('arbitrates simultaneous contacts, masks pickups and corrects prediction after recovery', () => {
  const r = new Race(settings),
    replica = new Replica(settings, 1)
  const item = r.pickups[0]!
  for (const driver of r.racers) {
    expect(driver.pilot).toBeUndefined()
    Object.assign(driver.car.current, item.position)
    driver.progress.frame.distance = item.at.distance
    item.visit(driver, 10)
  }
  expect(r.racers.map((d) => d.pickups)).toEqual([1, 0, 0, 0])
  expect(item.readyAt).toBe(490)
  r.tick = 180
  replica.apply(frame(r))
  expect(replica.pickups[0]!.readyAt).toBe(Infinity)
  replica.step(1, { ...boost, steer: 1 })
  expect(replica.player.car.current.steer).toBeGreaterThan(0)
  expect(r.racers[1]!.car.current.steer).toBe(0)
  r.recover(r.racers[1]!)
  r.step(neutral())
  replica.apply(frame(r))
  expect(replica.player.car.current.z).toBeCloseTo(r.racers[1]!.car.current.z)
  replica.dispose()
  r.dispose()
  expect(replica.prediction.disposed && r.fleet.disposed).toBe(true)
})
it('resolves simultaneous side and high speed rear impacts with boost and keeps cars inside walls', () => {
  const fleet = new Fleet([undefined, undefined, undefined, undefined], seats)
  const setup = [
    [-4, 0, 35, 0],
    [0, 0, 0, 0],
    [4, 0, -35, 0],
    [0, 6, 0, -70],
  ]
  fleet.cars.forEach((car, i) => {
    const [x, z, vx, vz] = setup[i]!
    car.body.setTranslation({ x: x!, y: car.body.translation().y, z: z! }, true)
    car.body.setLinvel({ x: vx!, y: 0, z: vz! }, true)
  })
  for (let j = 0; j < 12; j++)
    fleet.advance([neutral(), neutral(), neutral(), boost], [false, false, false, true])
  const [left, middle, right, rear] = fleet.cars.map((c) => c.current)
  expect(left!.x).toBeLessThan(middle!.x - 1.5)
  expect(right!.x).toBeGreaterThan(middle!.x + 1.5)
  expect(middle!.speed).toBeGreaterThan(5)
  expect(rear!.z - middle!.z).toBeGreaterThan(3.5)
  fleet.cars[2]!.body.setLinvel({ x: 55, y: 0, z: 0 }, true)
  for (let j = 0; j < 40; j++) fleet.advance(seats.map(neutral))
  expect(Math.abs(right!.x)).toBeLessThan(12)
  fleet.dispose()
})
it.each([0, 50, 100, 200])(
  'reconciles delayed traffic at %i ms each way with jitter, loss and reordering',
  (delay) => {
    type Delivery = { due: number; to: Round; index: number; bytes: ArrayBuffer; ordered: boolean }
    let queue: Delivery[] = [],
      tick = 0,
      n = 0,
      lost = 0,
      reordered = 0
    function channel(to: () => Round, index: number): Transport {
      return {
        close() {},
        send(bytes, ordered = false) {
          if (typeof bytes === 'string') return false
          n++
          if (!ordered && n % 13 === 0) {
            lost++
            return false
          }
          queue.push({
            due: tick + Math.round(delay * 0.06) + (ordered || n % 7 ? 0 : 6),
            to: to(),
            index,
            bytes,
            ordered,
          })
          return true
        },
      }
    }
    const hostLinks = new Map<number, Transport>()
    const host = new Round(settings, 0, 8, hostLinks)
    const client = new Round(settings, 1, 8, new Map([[0, channel(() => host, 1)]]))
    hostLinks.set(
      1,
      channel(() => client, 0),
    )
    for (const round of [host, client]) {
      round.gate.committed = true
      round.gate.start = 100
      Object.assign(round.input, boost)
    }
    const errors: number[] = []
    for (; tick < 3820; tick++) {
      if (tick === 390) host.release()
      if (tick === 600) client.release()
      const time = 100 + (tick * 1000) / 60
      host.advance(time)
      client.advance(time)
      for (const d of queue)
        if (d.due <= tick) {
          if (
            queue.some((x) => x.to === d.to && x.due > tick && queue.indexOf(x) < queue.indexOf(d))
          )
            reordered++
          d.to.receive(d.index, d.bytes, d.ordered)
        }
      queue = queue.filter((d) => d.due > tick)
      if (tick > 210 && tick < 600) {
        const a = host.display.racers[1]!.car.current,
          b = client.display.player.car.current
        errors.push(Math.hypot(a.x - b.x, a.z - b.z))
      }
    }
    expect(lost).toBeGreaterThan(0)
    expect(reordered).toBeGreaterThan(0)
    expect(host.display.racers[1]!.progress.laps).toBeGreaterThanOrEqual(0)
    expect(host.display.racers[1]!.car.current.z).not.toBe(
      circuit.position(circuit.plan.grid[0]!).z,
    )
    expect(client.display.results?.map((x) => x.id)).toEqual(host.display.results!.map((x) => x.id))
    expect(client.display.remaining).toBe(0)
    expect(host.stats.frames).toBe(1260)
    const peak = Math.max(...errors)
    console.log({
      delay,
      lost,
      reordered,
      peak,
      p95: errors.sort((a, b) => a - b)[Math.floor(0.95 * errors.length)],
      correction: client.stats.error / client.stats.corrections,
    })
    expect(peak).toBeLessThan(25)
    host.dispose()
    client.dispose()
  },
)
it('does not mistake a slow first frame for lost traffic during bounded preparation', () => {
  const link = new Peer(
    { listen: () => () => {}, post: async () => {} },
    { seat: 's1', epoch: 8, code: 'ABC234', uid: 'guest' },
    's1',
    'host',
    () => {},
    () => {},
  )
  link.status = 'connected'
  link.poll(6000, true)
  expect(link.status).toBe('connected')
  link.poll(6000, false)
  expect(link.status).toBe('reconnecting')
  link.close()
})
