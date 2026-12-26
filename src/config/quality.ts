export const profiles = {
  low: { pixelRatio: 1, reflectionScale: 0, shadowSize: 0, lod: 0 },
  balanced: { pixelRatio: 1.25, reflectionScale: 0.25, shadowSize: 512, lod: 1 },
  high: { pixelRatio: 1.5, reflectionScale: 0.5, shadowSize: 1024, lod: 2 },
  ultra: { pixelRatio: 2, reflectionScale: 0.75, shadowSize: 2048, lod: 3 },
} as const
export type Quality = keyof typeof profiles

export function renderScale(width: number, height: number, dpr: number, quality: Quality) {
  return Math.min(
    dpr,
    profiles[quality].pixelRatio,
    Math.sqrt(4_194_304 / Math.max(width * height, 1)),
  )
}

export type Preference = Quality | 'automatic'
export const preferences: Preference[] = ['automatic', 'low', 'balanced', 'high', 'ultra']
export function baseProfile(choice: Preference, coarse: boolean): Quality {
  return choice === 'automatic' ? (coarse ? 'balanced' : 'high') : choice
}

// Use a moving mean of the last three one-second windows. A long stall contributes
// at most 60 ms. A change discards history, including the framebuffer resize.
export class Adaptive {
  private history: number[] = []
  private time = 0
  private frames = 0
  private last = 0
  private healthy = 0
  private failedProbe = -1
  private probe = false
  private stage = 0
  private nextDraw = 0
  constructor(
    private choice: Preference,
    private readonly coarse: boolean,
  ) {}
  get base() {
    return baseProfile(this.choice, this.coarse)
  }
  get level() {
    return this.stage
  }
  get capped() {
    return this.stage === 7
  }
  get particles() {
    return this.stage < 3 && this.base !== 'low'
  }
  get skyline() {
    return this.stage >= 4 ? 0 : profiles[this.base].lod
  }
  get road() {
    return this.stage >= 5 ? 0 : profiles[this.base].lod
  }
  get detail(): Quality {
    return this.stage >= 6 ? 'low' : this.base
  }
  scale(w: number, h: number, dpr: number) {
    return (
      renderScale(w, h, this.stage >= 2 ? Math.min(dpr, 1) : dpr, this.base) *
      (this.stage === 0 ? 1 : this.stage === 1 ? 0.9 : 0.8)
    )
  }
  select(choice: Preference) {
    this.choice = choice
    this.stage = 0
    this.failedProbe = -1
    this.probe = false
    this.resetWindow()
  }
  resetWindow() {
    this.nextDraw = 0
    this.history.length = 0
    this.last = this.time = this.frames = this.healthy = 0
  }
  // Carry a fractional deadline so 40/45/90 Hz sources do not round down to 20/22.5 Hz.
  present(now: number) {
    if (!this.capped) return true
    if (now + 1 < this.nextDraw) return false
    const interval = 1000 / 30
    this.nextDraw =
      (this.nextDraw && now - this.nextDraw < interval ? this.nextDraw : now) + interval
    return true
  }
  // Sample native callbacks even at the 30 Hz presentation limit.
  observe(now: number) {
    if (this.choice !== 'automatic') return false
    const delta = now - this.last
    this.last = now
    if (delta <= 0 || delta > 250) return false
    this.time += Math.min(60, delta)
    this.frames++
    if (this.time < 1000) return false
    this.history.push(this.time / this.frames)
    this.frames = this.time = 0
    if (this.history.length < 3) return false
    if (this.history.length > 3) this.history.shift()
    const average = this.history.reduce((a, b) => a + b, 0) / 3
    this.healthy = average < 18 ? this.healthy + 1 : 0
    if (average > 21 && this.stage < 7) {
      // Failed upgrade probes extend the next recovery interval.
      if (this.probe) this.failedProbe = this.stage + 1
      this.probe = false
      this.stage++
    } else if (this.stage > 0 && this.healthy >= (this.stage === this.failedProbe ? 28 : 10)) {
      this.stage--
      this.probe = true
    } else return false
    this.resetWindow()
    return true
  }
}
