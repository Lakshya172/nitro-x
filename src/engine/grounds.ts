import * as T from 'three'
import { circuit as track } from '../game/grounds'
import { lightRig } from './studio'
import { addRoad, canvasMap } from './circuit'
import { basic, batch, skyline, type Box } from './city'
import { profiles, type Quality } from '../config/quality'

function sign(label: string, color: string, variant: 'logo' | 'turn' | 'grid' | 'distance') {
  const map = canvasMap(1024, 192, (ctx) => {
    ctx.fillStyle = '#090e19'
    ctx.fillRect(0, 0, 1024, 192)
    ctx.fillStyle = color
    if (variant === 'turn') {
      for (let i = 0; i < 6; i++) {
        ctx.save()
        ctx.translate(86 + i * 170, 96)
        ctx.scale(label === 'right' ? 1 : -1, 1)
        ctx.beginPath()
        ctx.moveTo(-76, -82)
        ctx.lineTo(-8, -82)
        ctx.lineTo(73, 0)
        ctx.lineTo(-8, 82)
        ctx.lineTo(-76, 82)
        ctx.lineTo(5, 0)
        ctx.fill()
        ctx.restore()
      }
    } else if (variant === 'distance') {
      ctx.fillRect(0, 0, 1024, 192)
      ctx.fillStyle = '#0b1015'
      ctx.textAlign = 'center'
      ctx.scale(2.4, 1)
      ctx.font = '900 144px Arial'
      ctx.fillText(label, 213, 149)
    } else {
      ctx.transform(1, 0, -0.24, 1, 24, 0)
      ctx.font = '900 98px Orbitron, Arial'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#edf7ff'
      ctx.fillText(label, variant === 'grid' ? 417 : 512, 132)
      ctx.fillStyle = color
      if (variant === 'grid') ctx.fillText('01', 830, 132)
      for (let j = 0; j < (variant === 'grid' ? 2 : 6); j++) {
        ctx.fillRect(22 + j * 28, 38, 16, 104)
        ctx.fillRect(982 - j * 28, 38, 16, 104)
      }
    }
  })
  return new T.MeshBasicMaterial({ map, side: T.DoubleSide })
}
function place(
  s: number,
  lateral: number,
  y: number,
  w: number,
  h: number,
  l: number,
  roll = 0,
): Box {
  const f = track.at(s)
  return [
    f.x - lateral * f.tz,
    y + lateral * f.slope,
    f.z + lateral * f.tx,
    w,
    h,
    l,
    Math.atan2(-f.tx, -f.tz),
    roll,
  ]
}
export function createGrounds(scene: T.Scene, quality: Quality) {
  const road = addRoad(scene),
    city = skyline(scene)
  scene.environment = lightRig()
  scene.environmentIntensity = 0.84
  scene.fog = new T.FogExp2(0x675979, 0.00265)
  const ambient = new T.HemisphereLight(0xd9e4ff, 0x766688, 1.35)
  const sun = new T.DirectionalLight(0xffcfac, 2.3)
  sun.position.set(3, 6, -4)
  const fill = new T.DirectionalLight(0x9acedf, 0.61)
  fill.position.set(-5, 3, 1)
  scene.add(ambient, sun, fill)
  const graphite: Box[] = [],
    metal: Box[] = [],
    lime: Box[] = [],
    white: Box[] = [],
    ice: Box[] = [],
    purple: Box[] = [],
    glass: Box[] = [],
    pink: Box[] = []
  const signs: { mesh: T.Mesh; range: number }[] = []
  const quad = new T.PlaneGeometry(1, 1)
  function board(
    mat: T.Material,
    d: number,
    x: number,
    y: number,
    w: number,
    h: number,
    rotate = 0,
    range = 305,
  ) {
    const [px, py, pz, , , , yaw] = place(d, x, y, w, h, 0.05)
    const mesh = new T.Mesh(quad, mat)
    mesh.position.set(px, py, pz)
    mesh.rotation.y = yaw! + rotate
    mesh.scale.set(w, h, 1)
    signs.push({ mesh, range })
    scene.add(mesh)
  }
  const brand = sign('NITRO-X', '#b5ff28', 'logo'),
    circuit = sign('NEON CITY', '#b5ff28', 'grid')
  const right = sign('right', '#b5ff28', 'turn'),
    left = sign('left', '#b5ff28', 'turn')
  const [entry, exit] = track.spec.tunnel
  const regions = [
    [380, 902, 1],
    [1040, 1190, -1],
    [1340, 1680, 1],
    [1725, 1785, -1],
    [1830, 1980, 1],
  ] as const
  const distances = [150, 100, 50].map((n) => sign(String(n), '#e6f5ff', 'distance'))
  for (const [begin, end, dir] of regions) {
    for (let s = begin; s < end; s += 28) {
      board(dir > 0 ? right : left, s, -15.8 * dir, 3.12, 8, 1.72, dir * 0.71)
      graphite.push(place(s, -15.8 * dir, 1.5, 0.25, 4, 0.26))
    }
    distances.forEach((mat, i) => {
      const s = begin - 150 + 50 * i
      // Continue the count inside the tunnel using a flush, readable sign.
      if (s > entry && s < exit) {
        board(mat, s, -10.5 * dir, 4.5, 2.5, 1.55)
        return
      }
      board(mat, s, -12.7 * dir, 2.7, 2.15, 1.28)
      graphite.push(place(s, -12.7 * dir, 1.7, 0.14, 2.5, 0.18))
    })
  }
  // Grid, finish gantry and corner-distance references.
  for (let j = 0; j < 48; j++)
    white.push(
      place(
        track.spec.finishDistance + (j % 2) * 0.43,
        -10.105 + j * 0.43,
        0.02,
        0.43,
        0.015,
        0.43,
      ),
    )
  for (const slot of track.plan.grid)
    for (let i = 0; i < 3; i++) {
      const n = slot.offset,
        d = slot.distance + 2.5 - i * 18
      white.push(
        place(d, n, 0.018, 2.93, 0.012, 0.12),
        place(d - 0.6, n - 1.42, 0.018, 0.1, 0.012, 1.2),
        place(d - 0.6, n + 1.42, 0.018, 0.1, 0.012, 1.2),
      )
    }
  for (const d of [32, 968, 1665]) {
    for (const side of [-1, 1]) {
      graphite.push(place(d, side * 13, 3.9, 1.08, 8.5, 1.49, side * 0.14))
      lime.push(place(d - 0.82, side * 12.95, 3.9, 0.14, 7.3, 0.12, side * 0.14))
      metal.push(place(d, side * 11.5, 5.9, 1, 3.2, 1, side * 0.87))
    }
    graphite.push(place(d, 0, 7.72, 26, 3.37, 1.38))
    metal.push(place(d, 0, 9.48, 26.36, 0.21, 1.65))
    lime.push(place(d - 0.75, 0, 6.09, 25.5, 0.11, 0.18))
    board(d === 32 ? circuit : brand, d - 0.72, 0, 7.82, 19.2, 2.88)
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++)
        white.push(place(d - 0.75, side * (10.1 + i * 0.77), 7.8, 0.35, 2.85, 0.12, -0.29))
    for (let j = -2; j <= 2; j++) {
      graphite.push(place(d, j * 0.94, 5.66, 0.83, 0.68, 0.62))
      lime.push(place(d - 0.34, j * 0.94, 5.66, 0.52, 0.36, 0.03))
    }
  }

  // The tunnel is entirely within the axial straight. Lighting rows are instanced.
  const mid = (entry + exit) / 2,
    len = exit - entry
  graphite.push(place(mid, 0, 9.2, 29, 1, len + 1))
  for (const side of [-1, 1]) {
    graphite.push(place(mid, side * 12.85, 4.3, 0.8, 9, len))
    glass.push(place(mid, side * 12.38, 4.9, 0.1, 4.8, len))
    ice.push(place(mid, side * 12.03, 2, 0.1, 0.12, len))
    purple.push(
      place(mid, side * 11.86, 6.4, 0.13, 0.16, len),
      place(mid, side * 6.7, 8.56, 0.15, 0.1, len),
    )
    for (let s = entry; s <= exit; s += 6) {
      metal.push(
        place(s, side * 12.27, 4.5, 0.4, 7.9, 0.44),
        place(s, side * 10.48, 7.49, 0.84, 4.3, 0.66, side * 0.97),
      )
      ice.push(
        place(s - 0.29, side * 12.09, 4.28, 0.1, 4.25, 0.13),
        place(s - 0.4, side * 10.36, 7.37, 0.17, 4.15, 0.11, side * 0.97),
      )
      white.push(place(s + 2, side * 4.75, 8.48, 0.45, 0.15, 4.3))
      purple.push(place(s, side * 7.07, 8.37, 3.5, 0.11, 0.15))
    }
  }
  for (const d of [entry, exit]) {
    graphite.push(place(d, 0, 10.56, 32, 4, 2))
    board(brand, d - 1.05, 0, 10.4, 15, 2.38)
    ice.push(place(d - 1.05, 0, 8.58, 27, 0.22, 0.07))
    for (const side of [-1, 1]) {
      graphite.push(place(d, 14 * side, 5, 3, 10, 2))
      ice.push(place(d - 1.07, 12.6 * side, 4.5, 0.25, 8.45, 0.16))
    }
  }

  // Pit pavilion and advertising along the boulevard.
  for (let i = 0; i < 12; i++) {
    const d = -18 + i * 14
    graphite.push(place(d, -25, 4.2, 18, 9, 14.02), place(d, -23, 9.16, 21, 0.65, 14.02))
    glass.push(place(d, -15.82, 6.53, 0.3, 3.39, 13.72), place(d, -15.86, 2.65, 0.32, 2.89, 13.7))
    ice.push(place(d, -12.45, 9.05, 0.16, 0.12, 13.74))
    pink.push(place(d, -15.8, 4.57, 0.53, 0.14, 13.89))
    for (let j = -6; j < 7; j += 2) metal.push(place(d + j, -15.59, 6.5, 0.15, 3.56, 0.09))
    if (i % 2 === 0) board(brand, d, -13, 2.92, 12.5, 2.25, Math.PI / 2)
  }
  for (let i = 0; i < 18; i++) {
    const d = i * 9
    graphite.push(place(d, 15, 4.41, 0.15, 8.82, 0.2))
    lime.push(place(d, 15, 6.34, 0.1, 4.96, 2.27))
    for (const y of [5.4, 6.05, 6.7]) graphite.push(place(d, 15, y, 0.13, 0.32, 2.31))
  }
  // Suspended harbour crossing with a sequence of illuminated portal frames.
  for (let s = 1390; s < 1620; s += 45) {
    for (const side of [-1, 1]) {
      graphite.push(place(s, side * 16, 10.5, 2.3, 60, 2, side * 0.072))
      pink.push(place(s - 1.05, side * 15.7, 21.5, 0.26, 36, 0.1, side * 0.072))
      metal.push(place(s, side * 9.1, 26, 1.4, 17, 1.8, side * 0.75))
    }
    graphite.push(place(s, 0, 33, 28, 2, 2))
    purple.push(place(s, 0, 31.84, 27, 0.29, 2.13))
  }
  const railDetails: Box[] = []
  for (let d = 9; d < track.length; d += 26) {
    if (d >= entry - 6 && d <= exit + 7) continue
    for (const side of [-1, 1]) {
      graphite.push(
        place(d, side * 12.57, 5.05, 0.18, 10.1, 0.19),
        place(d, side * 10.79, 10, 3.78, 0.24, 0.64, -side * 0.09),
      )
      white.push(place(d, side * 10.58, 9.91, 3.12, 0.11, 0.54, -side * 0.09))
      ice.push(place(d, side * 12.45, 7.48, 0.065, 4.99, 0.12))
      for (let i = 0; i < 4; i++)
        railDetails.push(place(d + i * 6.5, side * 12.16, 1.6, 0.26, 0.44, 0.14))
    }
  }
  const posts = batch(scene, basic(0x9da8bb), railDetails)
  batch(scene, basic(0x101425), graphite)
  batch(scene, basic(0x38405a), metal)
  batch(scene, basic(0xb5ff28), lime)
  batch(scene, basic(0xe7edff), white)
  batch(scene, basic(0x8de6ff), ice)
  batch(scene, basic(0x8e68ff), purple)
  batch(scene, basic(0xff538c), pink)
  batch(scene, basic(0x273654), glass)
  let tier = 0
  function setQuality(
    value: Quality,
    skylineLevel: number = profiles[value].lod,
    roadLevel: number = profiles[value].lod,
  ) {
    tier = profiles[value].lod
    posts.visible = tier > 0
    road(roadLevel)
    city(skylineLevel)
  }
  setQuality(quality)
  function update(x: number, z: number, s: number) {
    for (const item of signs) {
      const p = item.mesh.position
      const radius = item.range * (tier < 2 ? 0.78 : 1)
      item.mesh.visible = (p.x - x) ** 2 + (p.z - z) ** 2 < radius * radius
    }
    const shade =
      T.MathUtils.smoothstep(s, entry - 5, entry + 6) *
      (1 - T.MathUtils.smoothstep(s, exit - 6, exit + 5))
    sun.intensity = 2.3 - shade * 2.15
    fill.intensity = 0.61 + shade * (0.68 + 0.42 * Math.cos((s * Math.PI) / 3))
    scene.environmentIntensity = 0.84 + shade * 0.58
    return shade
  }
  return { update, setQuality }
}
