import * as T from 'three'
import { DriverControls } from '../controls/driver'
import { Race, type Result } from '../game/race'
import type { Session } from '../multiplayer/session'
import type { GridSettings } from '../game/contracts'
import { raceView } from './racing'
import { Driving } from '../game/driving'
import { TickClock } from '../game/clock'
import { Adaptive, profiles, type Preference } from '../config/quality'
import { createGrounds } from './grounds'
import { createRig, launchBlend } from './rig'
import { circuit } from '../game/grounds'
import { Chase, roadQuery } from './chase'
import type { DisplayOptions, Status } from './showroom'

export { initPhysics } from '../game/driving'
export function mountDrive(
  root: HTMLElement,
  options: DisplayOptions,
  report: (s: Status) => void,
  onPause: (paused: boolean) => void,
  settings?: GridSettings,
  finish?: (rows: readonly Result[] | undefined) => void,
  online?: Session,
) {
  const canvas = root.querySelector('canvas')!
  const quality = new Adaptive(options.quality, matchMedia('(pointer:coarse)').matches)
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: options.quality !== 'low' })
  if (!gl) {
    report('unsupported')
    return
  }
  const renderer = new T.WebGLRenderer({ canvas, context: gl })
  const scene = new T.Scene()
  const init = performance.now()
  const grounds = createGrounds(scene, quality.base)
  performance.clearMeasures('grounds')
  performance.measure('grounds', { start: init })
  const rig = createRig(
    settings?.mode === 'private'
      ? settings.drivers.find((d) => d.id === online?.room.seat)!.paint
      : options.color,
  )
  scene.add(rig.root, rig.dust)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const chase = new Chase(roadQuery(circuit), reduced)

  const sector = root.querySelector<HTMLElement>('[data-sector]')!
  const line = root.querySelector<SVGPathElement>('[data-route]')!
  const xs = circuit.frames.map((f) => f.x),
    zs = circuit.frames.map((f) => f.z)
  const minX = Math.min(...xs),
    minZ = Math.min(...zs)
  const scale = Math.min(148 / (Math.max(...zs) - minZ), 86 / (Math.max(...xs) - minX))
  const mapX = (z: number) => 8 + (z - minZ) * scale
  const mapY = (x: number) => 8 + (x - minX) * scale
  line.setAttribute(
    'd',
    circuit.frames
      .map((f, i) => (i ? 'L' : 'M') + mapX(f.z).toFixed(2) + ' ' + mapY(f.x).toFixed(2))
      .join('') + 'Z',
  )
  const shared = online?.attach()
  let delivered = false
  let race = settings?.mode === 'solo' ? new Race(settings) : undefined
  const initial = shared?.display ?? race
  const drive = initial ? undefined : new Driving()
  let sim = initial?.player.car ?? drive!
  const view = initial
    ? raceView(
        scene,
        rig,
        initial,
        reduced,
        root,
        options.color,
        settings?.mode === 'private'
          ? settings.drivers.filter((d) => d.id !== online!.room.seat).map((d) => d.paint)
          : undefined,
      )
    : undefined
  applyQuality()
  let released = 0,
    botTime = 0,
    worldTime = 0,
    recoveries = 0,
    peakBoost = 0
  const clock = new TickClock()
  const controls = new DriverControls()
  const input = { steer: 0, throttle: 0, brake: 0, nitro: false }
  const speed = root.querySelector<HTMLElement>('[data-speed]')!
  const gear = root.querySelector<HTMLElement>('[data-gear]')!
  const indicator = root.querySelector<HTMLElement>('[data-position]')!
  const debug = root.querySelector<HTMLElement>('[data-debug]')
  if (debug) debug.hidden = true
  const events = new AbortController()
  const opts = { signal: events.signal }
  let disposed = false,
    lost = false,
    paused = false,
    ready = false,
    snap = true,
    frame = 0
  let previousSpeed = -1,
    previousGear = '',
    elapsed = 0
  let started = 0,
    frames = 0,
    physics = 0,
    steps = 0,
    render = 0
  function applyQuality() {
    grounds.setQuality(quality.detail, quality.skyline, quality.road)
    view?.quality(quality.detail, quality.particles, quality.road)
    rig.quality(profiles[quality.detail].lod, quality.particles, quality.road)
    canvas.dataset.profile = quality.base
    canvas.dataset.reduction = String(quality.level)
  }

  function resize() {
    if (disposed || lost) return
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    const scale = quality.scale(width, height, devicePixelRatio)
    const w = Math.max(1, Math.round(width * scale)),
      h = Math.max(1, Math.round(height * scale))
    if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false)
    chase.resize(width / height)
    invalidate()
  }
  function invalidate() {
    if (!disposed && !frame && !lost && !document.hidden) frame = requestAnimationFrame(draw)
  }
  function pause(value: boolean) {
    if (
      disposed ||
      !ready ||
      (shared?.display ?? race)?.results ||
      (!value && (lost || document.hidden))
    )
      return
    paused = value
    race?.pause(value)
    controls.reset()
    shared?.release()
    if (paused && !shared) clock.pause()
    else {
      Object.assign(sim.previous, sim.current)
      clock.resume()
    }
    started = frames = physics = render = steps = 0
    elapsed = 0
    quality.resetWindow()
    onPause(value)
    invalidate()
  }
  function restart() {
    if (!race || !settings || lost || disposed) return
    race.dispose()
    if (race.fleet.disposed) released++
    race = new Race(settings)
    sim = race.player.car
    view?.clear()
    recoveries = botTime = worldTime = peakBoost = 0
    finish?.(undefined)
    snap = true
    chase.reset()
    pause(false)
  }
  function reset() {
    if (online) {
      online.reset()
      return
    }
    if (race && race.phase !== 'racing') return
    controls.reset()
    elapsed = 0
    clock.clear()
    if (race) {
      race.recover(race.player)
      recoveries = race.player.recoveries
    } else drive!.reset()
    rig.clear()
    chase.reset()
    if (!reduced)
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' })
    snap = true
    invalidate()
  }
  function step() {
    if (shared) return
    if (race) {
      if (race.results) return
      race.step(input)
      let active = 0
      for (const racer of race.racers) if (racer.boost) active++
      peakBoost = Math.max(peakBoost, active)
      if (race.results) {
        controls.reset()
        finish?.(race.results)
      }
    } else drive!.step(input)
    steps++
  }
  function hud() {
    const p = sim.current
    const km = Math.round(Math.abs(p.speed) * 3.6)
    const next =
      p.speed < -0.3 ? 'R' : km === 0 ? 'N' : String(Math.min(6, 1 + Math.floor(km / 38)))
    if (previousSpeed !== km) {
      speed.textContent = String(km).padStart(3, '0')
      speed.parentElement!.style.setProperty('--power', Math.min(100, km / 2.2) + '%')
      previousSpeed = km
    }
    if (previousGear !== next) {
      gear.textContent = next
      previousGear = next
    }
    indicator.style.transform =
      'translate(' + mapX(rig.root.position.z) + 'px,' + mapY(rig.root.position.x) + 'px)'
    const name = circuit.sector(rig.surface.distance).name
    if (sector.textContent !== name) sector.textContent = name
  }
  function diagnostics(now: number) {
    if (!started) {
      started = now
      physics = steps = render = 0
      botTime = race?.botMs ?? 0
      worldTime = race?.physicsMs ?? 0
      return
    }
    frames++
    const span = now - started
    if (span < 1000) return
    const fps = (frames * 1000) / span
    const stats = {
      fps,
      reduction: quality.level,
      stepMs: physics / Math.max(1, steps),
      renderMs: render / frames,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      tick: (shared?.display ?? race)?.fleet.tick ?? drive?.tick,
      cars: (shared?.display ?? race)?.racers.length ?? 1,
      boosted: peakBoost,
      botMs: race ? (race.botMs - botTime) / Math.max(1, steps) : 0,
      worldMs: race
        ? (race.physicsMs - worldTime) / Math.max(1, steps)
        : physics / Math.max(1, steps),
      released,
    }
    if (race) {
      botTime = race.botMs
      worldTime = race.physicsMs
      peakBoost = 0
    }
    canvas.dispatchEvent(new CustomEvent('drive:sample', { detail: stats }))
    if (debug)
      debug.textContent =
        Math.round(fps) +
        ' FPS · ' +
        stats.stepMs.toFixed(2) +
        ' ms physics · ' +
        stats.calls +
        ' draws'
    started = now
    frames = 0
    physics = steps = render = 0
  }
  function draw(now: number) {
    frame = 0
    if (disposed || lost || document.hidden) return
    if ((!paused || shared) && !(shared?.display ?? race)?.results && quality.observe(now)) {
      applyQuality()
      resize()
    }
    controls.sample(input)
    const display = shared?.display ?? race
    if (shared && !paused) Object.assign(shared.input, input)
    if (shared?.display.results && !delivered) {
      delivered = true
      onPause(false)
      controls.reset()
      finish?.(shared.display.results)
    }
    const begin = performance.now()
    clock.advance(now, step)
    physics += performance.now() - begin
    // Limit presentation only. Input and physics still run on every native callback.
    elapsed += clock.elapsed
    if (
      (!paused || shared) &&
      !(shared?.display ?? race)?.results &&
      !snap &&
      !quality.present(now)
    ) {
      invalidate()
      return
    }
    if (!paused || snap || shared) {
      if (display && display.player.recoveries !== recoveries) {
        recoveries = display.player.recoveries
        snap = true
        rig.clear()
        chase.reset()
      }
      const p = sim.current
      const alpha = shared?.clock.alpha ?? clock.alpha
      const ratio = launchBlend(sim.previous.speed, p.speed, alpha)
      rig.update(sim.previous, p, ratio, elapsed)
      const speed = T.MathUtils.lerp(sim.previous.speed, p.speed, ratio)
      const steering = T.MathUtils.lerp(sim.previous.steer, p.steer, ratio)
      grounds.update(rig.root.position.x, rig.root.position.z, rig.surface.distance)
      chase.follow(rig.target, rig.root.rotation.y, speed, Math.tanh(steering * 9), elapsed, snap)
      if (display) view?.update(display, alpha, elapsed, chase.camera, mapX, mapY)
      snap = false
      hud()
    }
    elapsed = 0
    const before = performance.now()
    try {
      renderer.render(scene, chase.camera)
    } catch (error) {
      console.error(error)
      pause(true)
      report('failed')
      return
    }
    render += performance.now() - before
    if (!ready) {
      ready = true
      online?.prepared()
      report('ready')
    }
    if ((!paused || shared) && !(shared?.display ?? race)?.results) {
      diagnostics(now)
      invalidate()
    }
  }
  if (import.meta.env.DEV && debug)
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.code === 'F3') {
          event.preventDefault()
          debug.hidden = !debug.hidden
        }
      },
      opts,
    )
  controls.bind(
    root,
    () => paused || !ready || !!(shared?.display ?? race)?.results,
    () => pause(!paused),
    reset,
  )
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  window.addEventListener('resize', resize, opts)
  window.addEventListener(
    'pageshow',
    (e) => {
      if (e.persisted) resize()
    },
    opts,
  )
  window.addEventListener('blur', () => pause(true), opts)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        pause(true)
        cancelAnimationFrame(frame)
        frame = 0
      } else resize()
    },
    opts,
  )
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault()
      pause(true)
      lost = true
      ready = false
      cancelAnimationFrame(frame)
      frame = 0
      report('lost')
    },
    opts,
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false
      resize()
    },
    opts,
  )
  function dispose() {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(frame)
    events.abort()
    observer.disconnect()
    controls.dispose()
    race?.dispose()
    drive?.dispose()
    const materials = new Set<T.Material>()
    const textures = new Set<T.Texture>()
    scene.traverse((obj) => {
      if (obj instanceof T.InstancedMesh) obj.dispose()
      if (obj instanceof T.Mesh || obj instanceof T.Points) obj.geometry.dispose()
      if (obj instanceof T.Mesh || obj instanceof T.Points || obj instanceof T.Sprite)
        materials.add(obj.material)
    })
    for (const mat of materials) {
      if (mat instanceof T.ShaderMaterial)
        for (const uniform of Object.values(mat.uniforms)) {
          if (uniform.value instanceof T.Texture) textures.add(uniform.value)
        }
      for (const value of Object.values(mat)) if (value instanceof T.Texture) textures.add(value)
      mat.dispose()
    }
    textures.forEach((texture) => texture.dispose())
    scene.environment?.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.dispatchEvent(
      new CustomEvent('drive:disposed', {
        detail: {
          world: race?.fleet.disposed ?? drive?.disposed,
          released,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
        },
      }),
    )
  }
  window.addEventListener(
    'pagehide',
    (e) => {
      if (e.persisted) {
        pause(true)
        cancelAnimationFrame(frame)
        frame = 0
      } else dispose()
    },
    opts,
  )
  resize()
  return {
    pause,
    restart,
    reset,
    dispose,
    changeQuality(next: Preference) {
      quality.select(next)
      applyQuality()
      resize()
    },
  }
}
