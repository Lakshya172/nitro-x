import * as T from 'three'
import { canvasMap } from './circuit'
import type { RaceDisplay } from '../multiplayer/replica'
import { createRig } from './rig'
import { profiles, type Quality } from '../config/quality'
import { circuit } from '../game/grounds'

function energy() {
  const canvas = canvasMap(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#efffcf')
    g.addColorStop(0.19, '#bdff37ee')
    g.addColorStop(0.56, '#64fc1570')
    g.addColorStop(1, '#69ff0000')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
  return new T.SpriteMaterial({
    map: canvas,
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  })
}
function jets(parent: T.Group, material: T.SpriteMaterial, reduced: boolean) {
  const group = new T.Group()
  parent.add(group)
  const flame = new T.MeshBasicMaterial({
    color: 0xcaff39,
    transparent: true,
    opacity: 0.7,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  for (const side of [-1, 1]) {
    const glow = new T.Sprite(material)
    glow.position.set(side * 0.723, 0.273, 2.43)
    glow.scale.set(1.26, 0.86, 1)
    group.add(glow)
    if (!reduced) {
      const trail = new T.Mesh(new T.ConeGeometry(0.074, 1.42, 9), flame)
      trail.rotation.x = Math.PI / 2
      trail.position.set(side * 0.723, 0.273, 3.055)
      group.add(trail)
      const tail = glow.clone()
      tail.position.z += 0.62
      tail.scale.set(0.48, 0.54, 1)
      group.add(tail)
    }
  }
  const sparks = new T.BufferGeometry()
  const points = new T.BufferAttribute(new Float32Array(54), 3)
  sparks.setAttribute('position', points)
  const burst = new T.Points(
    sparks,
    new T.PointsMaterial({ color: 0xe2ff72, size: 0.043, transparent: true, opacity: 0.86 }),
  )
  burst.frustumCulled = false
  group.add(burst)
  return (on: boolean, t: number, lod: number) => {
    group.visible = on
    burst.visible = !reduced && lod > 0
    if (!on || !burst.visible) return
    for (let i = 0; i < 18; i++) {
      const age = (t * 3.2 + i * 0.37) % 1
      points.setXYZ(
        i,
        (i % 2 ? 1 : -1) * 0.723 + Math.sin(i * 7) * age * 0.21,
        0.26 + Math.cos(i) * age * 0.18,
        2.42 + age * 1.78,
      )
    }
    points.needsUpdate = true
  }
}

function tokens(scene: T.Scene, light: T.SpriteMaterial) {
  const count = circuit.plan.pickups.length
  const bolt = new T.Shape()
  bolt.moveTo(0.02, 0.59)
  bolt.lineTo(-0.36, -0.085)
  bolt.lineTo(-0.07, -0.085)
  bolt.lineTo(-0.19, -0.61)
  bolt.lineTo(0.4, 0.1)
  bolt.lineTo(0.09, 0.1)
  bolt.lineTo(0.25, 0.59)
  bolt.closePath()
  const parts = [
    new T.TorusGeometry(0.82, 0.065, 6, 32),
    new T.ShapeGeometry(bolt),
    new T.CircleGeometry(0.81, 32),
  ]
  const colors = [0xb5ff28, 0xe7ff98, 0x123715]
  const meshes = parts.map((g, i) => {
    if (i === 2) g.translate(0, 0, -0.04)
    const m = new T.InstancedMesh(
      g,
      new T.MeshBasicMaterial({ color: colors[i]!, side: T.DoubleSide }),
      count,
    )
    m.frustumCulled = false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(m)
    return m
  })
  const halos = circuit.plan.pickups.map(() => {
    const sprite = new T.Sprite(light)
    sprite.scale.setScalar(3.45)
    scene.add(sprite)
    return sprite
  })
  const pose = new T.Object3D()
  return (race: RaceDisplay, t: number) => {
    let n = 0
    for (let i = 0; i < count; i++) {
      const item = race.pickups[i]!,
        p = item.position,
        halo = halos[i]!,
        car = race.player.car.current
      halo.visible =
        race.fleet.tick >= item.readyAt && (p.x - car.x) ** 2 + (p.z - car.z) ** 2 < 235 ** 2
      if (!halo.visible) continue
      pose.position.set(p.x, p.y + 1.42 + Math.sin(t * 3 + i) * 0.13, p.z)
      pose.rotation.y = Math.atan2(car.x - p.x, car.z - p.z) + 0.24 * Math.sin(t * 2)
      pose.updateMatrix()
      halo.position.copy(pose.position)
      for (const m of meshes) m.setMatrixAt(n, pose.matrix)
      n++
    }
    for (const m of meshes) {
      m.count = n
      m.instanceMatrix.needsUpdate = true
    }
  }
}
export function raceView(
  scene: T.Scene,
  rig: ReturnType<typeof createRig>,
  race: RaceDisplay,
  reduced: boolean,
  root: HTMLElement,
  paint: string,
  paints?: string[],
) {
  const colors = ['#ff501b', '#308aff', '#e6e9eb', '#ce40ff'].filter((c) => c !== paint)
  const glow = energy(),
    aura = energy(),
    items = tokens(scene, aura)
  aura.opacity = 0.42
  const indices = race.racers
    .map((_, i) => i)
    .sort((a, b) => Number(race.racers[b] === race.player) - Number(race.racers[a] === race.player))
  const entries = indices.map((_, i) => {
    const model = i ? createRig(colors[i - 1]!, true, rig.maps) : rig
    if (i) scene.add(model.root, model.dust)
    const marker = root.querySelector<HTMLElement>('[data-rival="' + i + '"]')
    if (marker) marker.style.backgroundColor = colors[i - 1]!
    return { model, marker, jet: jets(model.root, glow, reduced) }
  })
  const get = (key: string) => root.querySelector<HTMLElement>('[data-' + key + ']')!
  const lap = get('lap'),
    position = get('rank'),
    timer = get('time'),
    charge = get('charge'),
    countdown = get('countdown'),
    meter = get('nitro')
  let oldCharge = -1,
    lastTick = -1,
    boost = 0,
    particles = true,
    level = 2
  const write = (el: HTMLElement, value: string) => {
    if (el.textContent !== value) el.textContent = value
  }
  return {
    quality(q: Quality, dust: boolean, lighting: number) {
      particles = dust
      level = profiles[q].lod
      for (const entry of entries) entry.model.quality(level, particles, lighting)
    },
    clear() {
      lastTick = oldCharge = -1
      boost = 0
      for (const entry of entries) entry.model.clear()
    },
    update(
      r: RaceDisplay,
      alpha: number,
      elapsed: number,
      camera: T.PerspectiveCamera,
      mapX: (v: number) => number,
      mapY: (v: number) => number,
    ) {
      const t = reduced ? 0 : (r.tick + alpha) / 60
      items(r, t)
      for (let i = 0; i < entries.length; i++) {
        const racer = r.racers[indices[i]!]!,
          { model, marker, jet } = entries[i]!
        if (i) {
          const p = racer.car.current
          const d = (p.x - rig.root.position.x) ** 2 + (p.z - rig.root.position.z) ** 2
          model.root.visible = d < (level < 2 ? 170 : 240) ** 2
          model.dust.visible = particles && d < 48 ** 2
          if (model.root.visible) {
            model.update(racer.car.previous, p, alpha, elapsed)
            model.detail(d < (level < 2 ? 40 : 72) ** 2)
          }
          // Fan out markers within a car-length cluster on the small map.
          const spread = 1 - T.MathUtils.smoothstep(d, 0, 48 ** 2)
          const x = mapX(p.z) + (i === 3 ? 10 : -10) * spread
          const y = mapY(p.x) + (i === 1 ? -7 : 7) * spread
          marker!.style.transform = 'translate(' + x + 'px,' + y + 'px)'
        }
        jet(racer.boost && model.root.visible, t, particles ? level : 0)
      }
      const player = r.player
      boost += (Number(player.boost) - boost) * (1 - Math.exp(-elapsed * 7))
      if (!reduced) {
        const intro = 1 - T.MathUtils.smoothstep(r.tick + alpha, 0, 156)
        camera.position.y += intro * 2.3
        camera.position.z += intro * 6
        camera.position.x += intro * 4.2
        camera.rotateY(-intro * 0.018)
        camera.rotateX(-intro * 0.078)
        camera.fov += boost * 5
        camera.updateProjectionMatrix()
      }
      if (lastTick === r.tick) return
      lastTick = r.tick
      const left = Math.ceil(r.remaining / 60)
      write(timer, Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'))
      write(position, String(r.order.indexOf(player) + 1))
      write(lap, String(player.progress.laps + 1))
      write(
        countdown,
        paints && !r.tick
          ? 'SYNC'
          : r.tick < r.countdown
            ? String(Math.ceil((r.countdown - r.tick) / 60))
            : r.fleet.tick < 48
              ? 'GO!'
              : '',
      )
      const amount = Math.round(player.charge * 100)
      if (oldCharge !== amount) {
        write(charge, amount + '%')
        meter.style.setProperty('--charge', amount + '%')
        oldCharge = amount
      }
      meter.classList.toggle('firing', player.boost)
    },
  }
}
