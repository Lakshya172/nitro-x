import { tuning } from './contracts'
export const dt = 1 / tuning.stepHz
export class TickClock {
  private remainder = 0
  private last: number | undefined
  private running = true
  get alpha() {
    return this.remainder / dt
  }
  elapsed = 0
  pause() {
    this.running = false
    this.clear()
  }
  resume() {
    this.running = true
    this.clear()
  }
  clear() {
    this.last = undefined
    this.remainder = this.elapsed = 0
  }
  advance(nowMs: number, step: () => void) {
    if (!this.running) return
    this.elapsed = Math.min(6 * dt, Math.max(0, nowMs - (this.last ?? nowMs)) / 1000)
    this.last = nowMs
    this.remainder += this.elapsed
    while (this.remainder + 1e-9 >= dt) {
      this.remainder = Math.max(0, this.remainder - dt)
      step()
    }
  }
}
