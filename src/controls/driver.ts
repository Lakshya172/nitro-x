import type { DriverInput } from '../game/contracts'
import type { InputSource } from './input'

export type Action = 'left' | 'right' | 'accelerate' | 'brake' | 'nitro'
const mapping: Record<string, Action> = {
  KeyW: 'accelerate',
  ArrowUp: 'accelerate',
  KeyS: 'brake',
  ArrowDown: 'brake',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'nitro',
}
export class DriverControls implements InputSource {
  private held = new Map<string | number, Action>()
  private events = new AbortController()
  key(code: string, down: boolean) {
    const action = mapping[code]
    if (!action) return false
    if (down) this.held.set(code, action)
    else this.held.delete(code)
    return true
  }
  pointer(id: number, action?: Action) {
    if (action) this.held.set(id, action)
    else this.held.delete(id)
  }
  sample(target: DriverInput) {
    let left = false,
      right = false
    target.throttle = target.brake = 0
    target.nitro = false
    for (const action of this.held.values()) {
      if (action === 'left') left = true
      if (action === 'right') right = true
      if (action === 'brake') target.brake = 1
      if (action === 'accelerate') target.throttle = 1
      if (action === 'nitro') target.nitro = true
    }
    target.steer = Number(right) - Number(left)
  }
  bind(root: HTMLElement, paused: () => boolean, pause: () => void, reset: () => void) {
    const options = { signal: this.events.signal }
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return
        if (e.code === 'Escape') {
          e.preventDefault()
          if (!e.repeat) pause()
        } else if (!paused()) {
          if (e.code === 'KeyR' && !e.repeat) reset()
          if (mapping[e.code]) {
            e.preventDefault()
            if (!e.repeat) this.key(e.code, true)
          }
        }
      },
      options,
    )
    window.addEventListener('keyup', (e) => this.key(e.code, false), options)
    root.addEventListener(
      'pointerdown',
      (e) => {
        const button = (e.target as Element).closest<HTMLElement>('[data-action]')
        if (!button || paused() || e.button !== 0) return
        e.preventDefault()
        button.setPointerCapture(e.pointerId)
        this.pointer(e.pointerId, button.dataset.action as Action)
      },
      options,
    )
    const release = (e: PointerEvent) => this.pointer(e.pointerId)
    root.addEventListener('pointerup', release, options)
    root.addEventListener('pointercancel', release, options)
    root.addEventListener('lostpointercapture', release, options)
    window.addEventListener('orientationchange', () => this.reset(), options)
    window.screen.orientation?.addEventListener('change', () => this.reset(), options)
  }
  reset() {
    this.held.clear()
  }
  dispose() {
    this.reset()
    this.events.abort()
  }
}
