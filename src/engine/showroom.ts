import * as T from 'three'
import { profiles, renderScale, type Preference, baseProfile } from '../config/quality'
import { buildPrototype } from './prototype'
import { createStudio } from './studio'

export interface DisplayOptions {
  quality: Preference
  color: string
  spin: boolean
}
export type Status = 'loading' | 'ready' | 'unsupported' | 'lost' | 'failed'

export function mountShowroom(
  canvas: HTMLCanvasElement,
  initial: DisplayOptions,
  report: (state: Status) => void,
) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false })
  if (!gl) {
    report('unsupported')
    return
  }
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true })
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(32, 1, 0.1, 90)
  const { car, paint } = buildPrototype()
  scene.add(car)
  const { floor, uniforms, target, environment, wall } = createStudio(scene)
  let options = initial,
    disposed = false,
    lost = false,
    frame = 0,
    last = 0
  const startAngle = 0.76
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let angle = reduced ? startAngle : startAngle + 0.32,
    goal = startAngle
  let pointer: number | undefined,
    previousX = 0
  const controller = new AbortController()
  const events = { signal: controller.signal }

  function schedule() {
    if (!disposed && !lost && !document.hidden && !frame) frame = requestAnimationFrame(draw)
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || lost) return
    const profile = baseProfile(options.quality, matchMedia('(pointer: coarse)').matches)
    const dpr = renderScale(w, h, window.devicePixelRatio, profile)
    renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false)
    uniforms.resolution.value.set(canvas.width, canvas.height)
    const scale = profiles[profile].reflectionScale
    uniforms.reflecting.value = scale > 0
    target.setSize(
      Math.max(1, Math.floor(canvas.width * scale)),
      Math.max(1, Math.floor(canvas.height * scale)),
    )
    camera.aspect = w / h
    const distance = Math.max(8.15, 10.6 / camera.aspect)
    camera.fov = (2 * Math.atan(Math.max(2.23, 2.88 / camera.aspect) / distance) * 180) / Math.PI
    camera.position.set(0, 0.65 + distance * 0.183, distance)
    camera.lookAt(-0.12, 0.535, 0)
    camera.updateProjectionMatrix()
    schedule()
  }
  function draw(now: number) {
    frame = 0
    if (disposed || lost || document.hidden) return
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    if (options.spin && pointer === undefined) goal += dt * 0.32
    angle += (goal - angle) * (reduced ? 1 : 1 - Math.exp(-dt * (pointer === undefined ? 7 : 28)))
    car.rotation.y = uniforms.angle.value = angle
    try {
      if (uniforms.reflecting.value) {
        floor.visible = false
        scene.scale.y = -1
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        scene.scale.y = 1
        floor.visible = true
        renderer.setRenderTarget(null)
      }
      renderer.render(scene, camera)
    } catch (error) {
      console.error(error)
      report('failed')
      return
    }
    if (canvas.dataset.rendered !== 'true') {
      canvas.dataset.rendered = 'true'
      report('ready')
    }
    if (options.spin || Math.abs(goal - angle) > 0.0001) schedule()
  }
  function update(next: DisplayOptions) {
    const changed = next.quality !== options.quality
    options = next
    paint.color.set(next.color)
    if (changed) resize()
    schedule()
  }
  function stop() {
    cancelAnimationFrame(frame)
    frame = last = 0
    pointer = undefined
  }
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault()
      lost = true
      stop()
      delete canvas.dataset.rendered
      report('lost')
    },
    events,
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false
      resize()
    },
    events,
  )
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : resize()), events)
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      if (pointer !== undefined || event.button !== 0) return
      canvas.setPointerCapture(event.pointerId)
      pointer = event.pointerId
      previousX = event.clientX
    },
    events,
  )
  canvas.addEventListener(
    'pointermove',
    (event) => {
      if (pointer !== event.pointerId) return
      goal += ((event.clientX - previousX) * 5) / canvas.clientWidth
      previousX = event.clientX
      schedule()
    },
    events,
  )
  canvas.addEventListener(
    'lostpointercapture',
    (event) => {
      if (pointer === event.pointerId) pointer = undefined
    },
    events,
  )
  canvas.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Home') goal = startAngle
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
        goal += event.key === 'ArrowLeft' ? -0.25 : 0.25
      else return
      event.preventDefault()
      schedule()
    },
    events,
  )
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  window.addEventListener('resize', resize, events)
  update(initial)
  resize()
  function dispose() {
    if (disposed) return
    disposed = true
    stop()
    observer.disconnect()
    controller.abort()
    scene.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        obj.geometry.dispose()
        obj.material.dispose()
      }
    })
    environment.dispose()
    wall.dispose()
    target.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    delete canvas.dataset.rendered
  }
  window.addEventListener(
    'pagehide',
    (event) => {
      if (event.persisted) stop()
      else dispose()
    },
    events,
  )
  window.addEventListener(
    'pageshow',
    (e) => {
      if (e.persisted) resize()
    },
    events,
  )
  return {
    update,
    reset() {
      goal = startAngle
      schedule()
    },
    dispose,
  }
}
