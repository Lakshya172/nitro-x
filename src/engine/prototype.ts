import * as T from 'three'
import { Model, sample, type Point } from './geometry'

const wheelX = 1.43
const axle = 0.385
const radius = 0.414
const pi = Math.PI
const metal = (color: number, metalness = 0.65, roughness = 0.27) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })

// Longitudinal stations in metres. Nose points along -X.
const stations = [
  [-2.34, 0.49, 0.81, 0.53],
  [-2.23, 0.54, 0.94, 0.62],
  [-1.96, 0.59, 1.0, 0.725],
  [-1.7, 0.64, 1.03, 0.818],
  [-1.43, 0.68, 1.038, 0.855],
  [-1.16, 0.725, 1.008, 0.83],
  [-0.94, 0.755, 0.965, 0.79],
  [-0.64, 0.784, 0.943, 0.804],
  [0.35, 0.81, 0.963, 0.842],
  [0.82, 0.835, 1.01, 0.89],
  [1.2, 0.865, 1.061, 0.943],
  [1.52, 0.885, 1.069, 0.938],
  [1.91, 0.86, 1.023, 0.892],
  [2.15, 0.832, 0.985, 0.85],
  [2.26, 0.82, 0.922, 0.82],
]
function profile(x: number, index: number) {
  const i = stations.findIndex((row) => row[0]! >= x)
  if (i <= 0) return stations[i === 0 ? 0 : stations.length - 1]![index]!
  const a = stations[i - 1]!,
    b = stations[i]!
  return T.MathUtils.lerp(a[index]!, b[index]!, (x - a[0]!) / (b[0]! - a[0]!))
}

export function buildPrototype(rigged = false, opponent = false) {
  const wheels: { pivot: T.Group; rotor: T.Group; front: boolean }[] = []
  const m = new Model()
  const paint = metal(0xb5ff28, 0.62, 0.211)
  const rubber = metal(0x101114, 0.04, 0.77),
    carbon = metal(0x15171b, 0.36, 0.38)
  const intake = metal(0x030408, 0.07, 0.87),
    seam = metal(0x070907, 0.1, 0.5)
  const alloy = metal(0x9aa4b2, 0.89, 0.235),
    rim = metal(0x46556a, 0.84, 0.17)
  const glass = metal(0x071326, 0.69, 0.095)
  const led = new T.MeshBasicMaterial({ color: 0xf1ffff })
  const red = new T.MeshBasicMaterial({ color: 0xff1738 })
  const xs = sample(opponent ? 92 : 184).map((t) => -2.34 + 4.6 * t)
  // Wheels and headers share their geometry on both sides.
  for (const s of [-1, 1]) {
    const p = (x: number, y: number, z: number): Point => [x, y, z * s]
    const skin = xs.map((x): Point[] => {
      const h = profile(x, 1),
        w = profile(x, 2),
        f = profile(x, 3)
      const dx = Math.abs(Math.abs(x) - wheelX)
      const arch = dx <= radius ? axle + Math.sqrt(radius * radius - dx * dx) : 0.155
      const low = Math.max(arch, 0.16)
      const edge = Math.max(f - 0.077, low + 0.016)
      const z = w - (x < -2.2 ? 0.02 : 0)
      return [
        p(x, h + 0.008, 0),
        p(x, h, 0.39),
        p(x, h - 0.012, 0.51),
        p(x, h + (f - h) * 0.48, w * 0.64),
        p(x, f - 0.013, w * 0.77),
        p(x, f, w * 0.84),
        p(x, f - 0.008, w * 0.921),
        p(x, (f + edge) * 0.5, w * 0.98),
        p(x, edge, z),
        p(x, edge * 0.9 + low * 0.1, z),
        p(x, edge * 0.32 + low * 0.68, z - 0.056),
        p(x, low + 0.01, z - 0.016),
        p(x, low, z - 0.024),
      ]
    })
    m.surface(paint, skin)
    // Wheel well lips and return into the body.
    for (const a of [-wheelX, wheelX]) {
      const lip = sample(52).map((t) => {
        const x = a - radius * Math.cos(t * pi),
          y = axle + radius * Math.sin(t * pi)
        return p(x, y, profile(x, 2) - 0.007)
      })
      m.surface(
        carbon,
        lip.map(([x, y, z]) => [[x, y, z], p(x, y, 0.69)]),
      )
      m.line(paint, lip, 0.015)
      const z = a < 0 ? 0.918 : 0.949
      const wm = rigged ? new Model() : m
      const disk = (mat: T.Material, r: number, d: number, offset: number) =>
        wm.add(mat, new T.CylinderGeometry(r, r, d, opponent ? 24 : 56), p(a, axle, z + offset), [
          pi / 2,
          0,
          0,
        ])
      const ring = (mat: T.Material, r: number, tube: number, offset: number) =>
        wm.add(
          mat,
          new T.TorusGeometry(r, tube, opponent ? 5 : 8, opponent ? 28 : 64),
          p(a, axle, z + offset),
        )
      disk(rubber, 0.378, 0.18, 0)
      ring(rubber, 0.33, 0.053, 0.062)
      ring(carbon, 0.341, 0.004, 0.111)
      ring(rubber, 0.355, 0.003, 0.108)
      ring(rim, 0.306, 0.003, 0.122)
      disk(intake, 0.308, 0.01, 0.105)
      disk(alloy, 0.228, 0.012, 0.112)
      ring(rim, 0.285, 0.018, 0.116)
      ring(alloy, 0.298, 0.004, 0.128)
      if (!rigged) m.box(paint, [0.082, 0.215, 0.028], p(a + 0.174, axle, z + 0.128))
      for (let j = 0; j < 10; j++) {
        const theta = (j * 2 * pi) / 10
        const spoke = (r: number, off: number, depth: number) =>
          p(a + Math.cos(theta + off) * r, axle + Math.sin(theta + off) * r, z + depth)
        wm.surface(rim, [
          [spoke(0.05, 0, 0.132), spoke(0.05, 0.55, 0.132)],
          [spoke(0.235, 0.14, 0.145), spoke(0.235, 0.29, 0.145)],
          [spoke(0.29, 0.04, 0.128), spoke(0.29, 0.18, 0.128)],
        ])
        wm.line(
          alloy,
          [spoke(0.06, 0, 0.134), spoke(0.235, 0.14, 0.146), spoke(0.29, 0.04, 0.135)],
          0.005,
        )
        for (const t of [0, 0.3])
          wm.add(intake, new T.CylinderGeometry(0.008, 0.008, 0.005, 6), spoke(0.2, t, 0.12), [
            pi / 2,
            0,
            0,
          ])
      }
      disk(rim, 0.076, 0.044, 0.124)
      disk(alloy, 0.04, 0.012, 0.15)
      disk(carbon, 0.032, 0.013, 0.152)
      if (rigged) {
        const pivot = new T.Group(),
          rotor = new T.Group(),
          batch = wm.finish()
        pivot.position.set(a, axle, s * z)
        batch.position.copy(pivot.position).negate()
        rotor.add(batch)
        const caliper = new T.Mesh(new T.BoxGeometry(0.082, 0.215, 0.028), paint)
        caliper.position.set(0.174, 0, s * 0.128)
        pivot.add(rotor, caliper)
        wheels.push({ pivot, rotor, front: a < 0 })
      }
    }
    // Side sill, door seams, side duct and mirror.
    m.surface(carbon, [
      [p(-1.03, 0.18, 0.96), p(0.99, 0.19, 1.02)],
      [p(-1.05, 0.1, 1.02), p(1.08, 0.105, 1.065)],
      [p(-1.05, 0.096, 0.72), p(1.08, 0.096, 0.72)],
    ])
    m.line(paint, [p(-1, 0.12, 1.019), p(0.45, 0.126, 1.054), p(0.96, 0.16, 1.052)], 0.01)
    m.surface(intake, [
      [p(0.22, 0.26, 0.949), p(0.33, 0.34, 0.967)],
      [p(0.807, 0.245, 1.001), p(0.971, 0.748, 1.041)],
      [p(0.92, 0.232, 1.002), p(0.983, 0.744, 1.043)],
    ])
    m.line(carbon, [p(0.25, 0.261, 0.954), p(0.89, 0.227, 1.012), p(0.993, 0.75, 1.027)], 0.012)
    m.line(
      seam,
      [
        p(-0.75, 0.796, 0.821),
        p(-0.792, 0.7, 0.95),
        p(-0.79, 0.285, 0.95),
        p(-0.66, 0.201, 0.943),
        p(0.26, 0.205, 0.95),
        p(0.651, 0.53, 0.973),
        p(0.69, 0.825, 0.912),
      ],
      0.004,
    )
    m.box(carbon, [0.152, 0.023, 0.024], p(0.378, 0.729, 0.965))
    m.line(carbon, [p(-0.55, 0.819, 0.84), p(-0.555, 0.88, 0.955), p(-0.616, 0.924, 1.055)], 0.026)
    m.add(
      carbon,
      new T.SphereGeometry(1, 20, 10).scale(0.119, 0.06, 0.135),
      p(-0.612, 0.951, 1.056),
    )
    m.add(
      paint,
      new T.SphereGeometry(1, 20, 10).scale(0.121, 0.044, 0.137),
      p(-0.625, 0.975, 1.056),
    )

    // Swept glazing with narrow A-pillars.
    const cabin = [
      [-1.023, 0.755, 0.773, 0.745],
      [-0.81, 0.884, 0.764, 0.716],
      [-0.52, 1.045, 0.952, 0.667],
      [-0.225, 1.184, 1.105, 0.624],
      [-0.13, 1.211, 1.133, 0.617],
      [0.12, 1.236, 1.155, 0.616],
      [0.535, 1.224, 1.14, 0.626],
      [0.74, 1.18, 1.084, 0.632],
      [1.035, 1.085, 1.02, 0.638],
      [1.69, 0.87, 0.89, 0.67],
    ]
    const panes = cabin.map(([x, h, f, w]) =>
      sample(10).map((t) => p(x!, h! - (h! - f!) * t * t, w! * t)),
    )
    m.surface(glass, panes.slice(0, 4))
    m.surface(paint, panes.slice(3, 8))
    m.surface(glass, panes.slice(7))
    const rail = panes.map((row) => row[10]!)
    const belt = cabin.map((row) => p(row[0]!, profile(row[0]!, 3) - 0.005, 0.838))
    m.surface(
      glass,
      rail.map((v, i) => [v, belt[i]!]),
    )
    m.line(paint, rail, 0.027)
    m.line(carbon, belt.slice(1, 9), 0.014)
    m.surface(paint, [
      [rail[6]!, belt[7]!],
      [rail[7]!, belt[8]!],
      [rail[9]!, p(1.72, 0.92, 0.897)],
    ])
    m.line(
      seam,
      [p(-2.3, 0.536, 0.41), p(-1.92, 0.596, 0.505), p(-1.49, 0.68, 0.516), p(-1.01, 0.756, 0.516)],
      0.004,
    )
    // Graphite stripes follow the hood and roof creases.
    m.surface(
      carbon,
      xs
        .filter((x) => x < -1.01)
        .map((x) => [p(x, profile(x, 1) + 0.01, 0.026), p(x, profile(x, 1) + 0.007, 0.139)]),
    )
    m.surface(
      carbon,
      cabin.slice(3, 8).map(([x, h]) => [p(x!, h! + 0.002, 0.026), p(x!, h! - 0.001, 0.139)]),
    )
    m.surface(intake, [
      [p(-1.91, 0.61, 0.29), p(-1.9, 0.606, 0.446)],
      [p(-1.49, 0.683, 0.213), p(-1.53, 0.67, 0.458)],
    ])
    for (let i = 0; i < 4; i++)
      m.box(
        rim,
        [0.026, 0.012, 0.138 + i * 0.019],
        p(-1.855 + i * 0.083, 0.62 + i * 0.015, 0.364 - i * 0.006),
        [0, 0, 0.17],
      )
    m.line(seam, [p(1.35, 0.959, 0.692), p(1.86, 0.888, 0.767), p(2.19, 0.842, 0.73)], 0.004)
    for (let k = 0; k < 4; k++)
      m.box(led, [0.009, 0.036, 0.018], p(-2.362, 0.481, 0.57 + k * 0.062))
    // Front lamp apertures and twin LED strips.
    m.surface(carbon, [
      [p(-2.355, 0.504, 0.385), p(-2.355, 0.419, 0.465)],
      [p(-2.343, 0.539, 0.795), p(-2.346, 0.438, 0.795)],
      [p(-2.168, 0.606, 0.913), p(-2.213, 0.505, 0.923)],
    ])
    for (const dy of [0, 0.041]) {
      m.line(
        led,
        [p(-2.365, 0.45 + dy, 0.464 + dy), p(-2.36, 0.471 + dy, 0.79), p(-2.237, 0.53 + dy, 0.927)],
        0.011,
      )
    }
    m.surface(intake, [
      [p(-2.363, 0.377, 0.516), p(-2.376, 0.154, 0.615)],
      [p(-2.358, 0.405, 0.803), p(-2.378, 0.158, 0.859)],
      [p(-2.254, 0.476, 0.926), p(-2.269, 0.168, 0.953)],
    ])
    for (let j = 0; j < 4; j++)
      m.box(rim, [0.031, 0.016, 0.215], p(-2.374, 0.207 + j * 0.05, 0.736))
    m.surface(paint, [
      [p(-2.386, 0.157, 0.573), p(-2.364, 0.385, 0.448)],
      [p(-2.386, 0.157, 0.619), p(-2.364, 0.386, 0.518)],
    ])
    m.surface(carbon, [
      [p(-2.42, 0.107, 0), p(-2.408, 0.144, 0)],
      [p(-2.416, 0.117, 0.823), p(-2.408, 0.158, 0.846)],
      [p(-2.286, 0.116, 1.004), p(-2.261, 0.176, 1.006)],
      [p(-1.85, 0.12, 1.005), p(-1.858, 0.16, 1.001)],
    ])
    m.box(carbon, [0.125, 0.133, 0.035], p(1.921, 0.905, 0.61), [0, 0, -0.43])
    m.box(carbon, [0.26, 0.114, 0.021], p(1.966, 0.978, 1.019), [0, 0, 0.13])
    m.line(red, [p(2.283, 0.698, 0.082), p(2.283, 0.701, 0.897), p(2.089, 0.731, 0.999)], 0.02)
    m.add(alloy, new T.CylinderGeometry(0.083, 0.083, 0.17, 32), p(2.227, 0.273, 0.723), [
      0,
      0,
      pi / 2,
    ])
    m.add(intake, new T.CylinderGeometry(0.068, 0.068, 0.17, 32), p(2.231, 0.273, 0.723), [
      0,
      0,
      pi / 2,
    ])
  }
  m.box(carbon, [4.32, 0.165, 1.57], [0, 0.196, 0])
  m.box(carbon, [0.147, 0.066, 1.754], [-2.314, 0.127, 0])
  m.box(paint, [0.22, 0.348, 1.614], [-2.231, 0.329, 0])
  m.surface(intake, [
    [
      [-2.358, 0.382, -0.436],
      [-2.358, 0.382, 0.436],
    ],
    [
      [-2.39, 0.142, -0.58],
      [-2.39, 0.142, 0.58],
    ],
  ])
  for (let j = -8; j <= 8; j++) m.box(carbon, [0.017, 0.192, 0.009], [-2.38, 0.25, j * 0.05])
  for (let j = 0; j < 5; j++)
    m.box(rim, [0.012, 0.006, 0.88 + j * 0.038], [-2.392, 0.33 - j * 0.038, 0])
  m.box(paint, [0.19, 0.65, 1.833], [2.164, 0.488, 0])
  m.box(intake, [0.11, 0.148, 1.813], [2.212, 0.664, 0])
  m.box(carbon, [0.137, 0.25, 1.781], [2.217, 0.273, 0])
  m.box(carbon, [0.238, 0.037, 2.033], [1.961, 0.976, 0], [0, 0, 0.11])
  return { car: m.finish(), paint, wheels, brakeLights: red, headlights: led }
}
