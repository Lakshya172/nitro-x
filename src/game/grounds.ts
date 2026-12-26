// All distances and offsets are metres. Positive offsets point right in travel order.
export interface TrackAddress {
  trackId: string
  distance: number
  offset: number
}
export interface TrackProgress extends TrackAddress {
  completedLaps: number
  nextCheckpoint: number
}
export interface VehicleSample extends TrackAddress {
  vehicleId: string
  tick: number
  yaw: number
  speed: number
}
export interface GridSlot extends TrackAddress {
  slot: number
}
export interface Sector {
  name: string
  start: number
}
export interface CircuitSpec {
  id: string
  pickups: readonly (readonly [number, number])[]
  finishDistance: number
  width: number
  controls: readonly (readonly [number, number])[]
  sectors: readonly Sector[]
  tunnel: readonly [number, number]
}
export interface CircuitPlan {
  grid: GridSlot[]
  checkpoints: readonly TrackAddress[]
  pickups: readonly TrackAddress[]
}
export interface TrackFrame {
  x: number
  z: number
  tx: number
  tz: number
  slope: number
  curvature: number
  distance: number
  offset: number
}
export const emptyFrame = (): TrackFrame => ({
  x: 0,
  z: 0,
  tx: 0,
  tz: -1,
  slope: 0,
  curvature: 0,
  distance: 0,
  offset: 0,
})
const wrap = (x: number, n: number) => ((x % n) + n) % n
export const angleDelta = (to: number, from: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export const neonCity: CircuitSpec = {
  id: 'neon-city-01',
  width: 24,
  finishDistance: 13,
  pickups: [
    [86, -4.87],
    [86, 4.87],
    [222, 0],
    [378, -3],
    [569, 4],
    [782, -3],
    [959, 0],
    [1116, 4],
    [1254, -4],
    [1406, 0],
    [1591, 3],
    [1722, -4],
    [1886, 0],
    [1998, 4],
  ],
  controls: [
    [0, 0],
    [0, -120],
    [0, -260],
    [0, -400],
    [64, -512],
    [222, -550],
    [350, -478],
    [362, -338],
    [245, -240],
    [242, -116],
    [386, -32],
    [427, 103],
    [340, 209],
    [218, 192],
    [152, 162],
    [52, 204],
    [0, 120],
  ],
  sectors: [
    { name: 'Launch District', start: 0 },
    { name: 'Pulse Tunnel', start: 178 },
    { name: 'Skyline Bend', start: 318 },
    { name: 'The Switchback', start: 860 },
    { name: 'Harbour Viaduct', start: 1360 },
  ],
  tunnel: [178, 292],
}

// Periodic uniform cubic B-spline. Dense sampling is used only during construction.
function spline(spec: CircuitSpec) {
  const controls = spec.controls
  const points: TrackFrame[] = []
  let distance = 0
  for (let i = 0; i <= controls.length * 160; i++) {
    const k = Math.floor(i / 160),
      t = i / 160 - k,
      u = 1 - t
    const weights = [u ** 3, 4 - 6 * t * t + 3 * t ** 3, 4 - 6 * u * u + 3 * u ** 3, t ** 3]
    const p = emptyFrame()
    weights.forEach((weight, j) => {
      const [x, z] = controls[wrap(k + j - 1, controls.length)]!
      p.x += (weight * x) / 6
      p.z += (weight * z) / 6
    })
    const prev = points.at(-1)
    if (prev) distance += Math.hypot(p.x - prev.x, p.z - prev.z)
    p.distance = distance
    points.push(p)
  }
  return points
}

export class Circuit {
  readonly frames: TrackFrame[] = []
  readonly length: number
  readonly spacing: number
  readonly halfWidth: number
  readonly plan: CircuitPlan
  readonly spec: CircuitSpec
  constructor(spec: CircuitSpec) {
    this.spec = spec
    const dense = spline(spec)
    this.length = dense.at(-1)!.distance
    this.halfWidth = spec.width / 2
    const count = Math.ceil(this.length / 2.25)
    this.spacing = this.length / count
    let j = 1
    for (let i = 0; i < count; i++) {
      const distance = i * this.spacing
      while (dense[j]!.distance < distance) j++
      const a = dense[j - 1]!,
        b = dense[j]!,
        t = (distance - a.distance) / (b.distance - a.distance)
      this.frames.push({ ...emptyFrame(), distance, x: mix(a.x, b.x, t), z: mix(a.z, b.z, t) })
    }
    this.frames.forEach((f, i) => {
      const a = this.frames[wrap(i - 1, count)]!,
        b = this.frames[(i + 1) % count]!
      const m = Math.hypot(b.x - a.x, b.z - a.z)
      f.tx = (b.x - a.x) / m
      f.tz = (b.z - a.z) / m
    })
    this.frames.forEach((f, i) => {
      const a = this.frames[wrap(i - 3, count)]!,
        b = this.frames[(i + 3) % count]!
      f.curvature =
        Math.atan2(a.tz * b.tx - a.tx * b.tz, a.tx * b.tx + a.tz * b.tz) / (6 * this.spacing)
      f.slope = Math.tanh(f.curvature * 80) * 0.047
    })
    this.plan = {
      grid: [0, 1, 2, 3].map((slot) => ({
        trackId: spec.id,
        slot,
        distance: wrap(3.5 - Math.floor(slot / 2) * 9, this.length),
        offset: slot % 2 ? 4.87 : -4.87,
      })),
      checkpoints: Array.from({ length: 24 }, (_, i) => ({
        trackId: spec.id,
        distance: wrap(spec.finishDistance + (i * this.length) / 24, this.length),
        offset: 0,
      })),
      pickups: spec.pickups.map(([distance, offset]) => ({ trackId: spec.id, distance, offset })),
    }
  }
  at(distance: number, out = emptyFrame()) {
    const d = wrap(distance, this.length),
      u = d / this.spacing,
      i = Math.floor(u),
      t = u - i
    const a = this.frames[i % this.frames.length]!,
      b = this.frames[(i + 1) % this.frames.length]!
    out.x = mix(a.x, b.x, t)
    out.z = mix(a.z, b.z, t)
    out.tx = mix(a.tx, b.tx, t)
    out.tz = mix(a.tz, b.tz, t)
    const m = Math.hypot(out.tx, out.tz)
    out.tx /= m
    out.tz /= m
    out.slope = mix(a.slope, b.slope, t)
    out.curvature = mix(a.curvature, b.curvature, t)
    out.distance = d
    out.offset = 0
    return out
  }
  position(address: TrackAddress) {
    if (address.trackId !== this.spec.id) throw Error('Wrong circuit')
    const f = this.at(address.distance)
    return {
      x: f.x - f.tz * address.offset,
      y: f.slope * address.offset,
      z: f.z + f.tx * address.offset,
    }
  }
  project(x: number, z: number, out = emptyFrame()) {
    let best = Infinity,
      index = 0
    const list = this.frames
    for (let i = 0; i < list.length; i++) {
      const f = list[i]!,
        dx = x - f.x,
        dz = z - f.z
      const d = dx * dx + dz * dz
      if (d < best) {
        index = i
        best = d
      }
    }
    const near = list[index]!
    this.at(near.distance + (x - near.x) * near.tx + (z - near.z) * near.tz, out)
    this.at(out.distance + (x - out.x) * out.tx + (z - out.z) * out.tz, out)
    out.offset = (z - out.z) * out.tx - (x - out.x) * out.tz
    return out
  }
  sector(distance: number) {
    const list = this.spec.sectors
    for (let i = list.length - 1; i >= 1; i--) if (distance >= list[i]!.start) return list[i]!
    return list[0]!
  }
}
export const circuit = new Circuit(neonCity)

export interface Strip {
  positions: Float32Array
  indices: Uint32Array
  uv: Float32Array
}
// A duplicated end row preserves texture phase. Collider construction welds that row.
export function ribbon(
  track: Circuit,
  left: number,
  right: number,
  y0 = 0,
  y1 = y0,
  period = 12,
): Strip {
  const rows = track.frames.length
  const positions = new Float32Array((rows + 1) * 6),
    uv = new Float32Array((rows + 1) * 4),
    indices = new Uint32Array(rows * 6)
  const repeats = Math.max(1, Math.round(track.length / period))
  for (let i = 0; i <= rows; i++) {
    const f = track.frames[i % rows]!
    for (let side = 0; side < 2; side++) {
      const x = side ? right : left
      positions.set(
        [f.x - f.tz * x, (side ? y1 : y0) + f.slope * x, f.z + f.tx * x],
        6 * i + side * 3,
      )
      uv.set([side, (repeats * i) / rows], 4 * i + side * 2)
    }
    const j = i * 2
    if (i < rows) indices.set([j, j + 1, j + 2, j + 1, j + 3, j + 2], 6 * i)
  }
  return { positions, indices, uv }
}
export function surfaces(track: Circuit) {
  const w = track.halfWidth
  return {
    road: ribbon(track, -w, w, 0, 0, 24),
    left: ribbon(track, -w, -w, 1.48, -0.2),
    right: ribbon(track, w, w, -0.2, 1.48),
  }
}
export const deck = surfaces(circuit)
