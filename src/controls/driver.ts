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
  private owners = new Map<number, HTMLElement>()
  private release(id: number) {
    const button = this.owners.get(id)
    if (!button) return
    this.pointer(id)
    this.owners.delete(id)
    if (!Array.from(this.owners.values()).includes(button)) delete button.dataset.held
    if (button.hasPointerCapture?.(id)) button.releasePointerCapture(id)
  }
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
          if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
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
        try {
          button.setPointerCapture?.(e.pointerId)
        } catch {
          // A cancelled touch may have lost its active pointer before dispatch.
          return
        }
        this.owners.set(e.pointerId, button)
        button.dataset.held = ''
        this.pointer(e.pointerId, button.dataset.action as Action)
      },
      options,
    )
    const release = (e: PointerEvent) => this.release(e.pointerId)
    window.addEventListener(
      'pointermove',
      (e) => {
        const button = this.owners.get(e.pointerId)
        if (!button) return
        const { left, right, top, bottom } = button.getBoundingClientRect()
        if (e.clientX < left || e.clientX >= right || e.clientY < top || e.clientY >= bottom)
          release(e)
      },
      options,
    )
    window.addEventListener('pointerup', release, options)
    window.addEventListener(
      'pointerout',
      (e) => {
        if (!e.relatedTarget) release(e)
      },
      options,
    )
    window.addEventListener('pointercancel', release, options)
    root.addEventListener('lostpointercapture', release, options)
    const landscape = matchMedia('(orientation: landscape)')
    landscape.addEventListener?.('change', () => this.reset(), options)
    window.addEventListener('orientationchange', () => this.reset(), options)
    window.screen.orientation?.addEventListener?.('change', () => this.reset(), options)
  }
  reset() {
    for (const id of this.owners.keys()) this.release(id)
    this.held.clear()
  }
  dispose() {
    this.reset()
    this.events.abort()
  }
}
