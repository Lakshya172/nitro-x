import { describe, it, expect } from 'vitest'
import { Adaptive, preferences } from '../../src/config/quality'
import { DriverControls } from '../../src/controls/driver'
import { launchBlend } from '../../src/engine/rig'
import { TickClock } from '../../src/game/clock'

function fixture() {
  const auto = new Adaptive('automatic', true)
  let now = 1000
  auto.observe(now)
  return {
    auto,
    run(ms: number, frames: number) {
      for (let i = 0; i < frames; i++) auto.observe((now += ms))
    },
  }
}
describe('automatic graphics', () => {
  it('ignores isolated stalls, borderline cadence and interruptions', () => {
    const { auto, run } = fixture()
    expect(auto.base).toBe('balanced')
    expect(auto.scale(844, 390, 3)).toBe(1.25)
    run(16, 150)
    run(204, 1)
    run(20, 350)
    expect(auto.level).toBe(0)
    auto.resetWindow()
    run(40, 50)
    auto.resetWindow()
    run(30000, 1)
    run(40, 50)
    expect(auto.level).toBe(0)
  })
  it('degrades in order after sustained pressure without changing the preference', () => {
    const { auto, run } = fixture()
    run(40, 74)
    expect(auto.level).toBe(0)
    run(40, 1)
    expect(auto.scale(800, 400, 3)).toBeCloseTo(1.125)
    run(40, 76)
    expect(auto.scale(800, 400, 3)).toBe(0.8)
    expect(auto.particles).toBe(true)
    run(40, 76)
    expect(auto.particles).toBe(false)
    expect(auto.skyline).toBe(1)
    run(40, 76)
    expect(auto.skyline).toBe(0)
    expect(auto.road).toBe(1)
    run(40, 76)
    expect(auto.road).toBe(0)
    expect(auto.detail).toBe('balanced')
    run(40, 76)
    expect(auto.detail).toBe('low')
    expect(auto.capped).toBe(false)
    run(40, 76)
    expect(auto.capped).toBe(true)
    expect(auto.base).toBe('balanced')
  })
  it('requires stable headroom to recover and backs off a failed upgrade', () => {
    const { auto, run } = fixture()
    run(40, 75)
    run(16, 640)
    expect(auto.level).toBe(1)
    run(16, 130)
    expect(auto.level).toBe(0)
    run(40, 76)
    expect(auto.level).toBe(1)
    run(16, 1100)
    expect(auto.level).toBe(1)
    run(16, 820)
    expect(auto.level).toBe(0)
  })
  it('pins every manual profile and resets the automatic controller', () => {
    const { auto, run } = fixture()
    run(50, 650)
    expect(auto.capped).toBe(true)
    for (const quality of preferences.slice(1)) {
      auto.select(quality)
      run(48, 1000)
      expect(auto.detail).toBe(quality)
      expect(auto.level).toBe(0)
    }
    auto.select('automatic')
    expect(auto.level).toBe(0)
    expect(new Adaptive('automatic', false).base).toBe('high')
  })
  it.each([30, 40, 45, 60, 90, 120])('draws 30 times at a %i Hz input rate under the cap', (hz) => {
    const { auto, run } = fixture()
    run(50, 650)
    expect(auto.capped).toBe(true)
    let draws = 0
    for (let i = 0; i < hz; i++) if (auto.present(100000 + (i * 1000) / hz)) draws++
    expect(draws).toBe(30)
    expect(auto.present(300000)).toBe(true)
    auto.select('low')
    expect(auto.present(300001)).toBe(true)
  })
  it('preserves 60 Hz ticks during sustained poor cadence', () => {
    const { auto, run } = fixture()
    const clock = new TickClock()
    let ticks = 0
    for (let i = 0; i <= 900; i++) {
      clock.advance(40 * i, () => ticks++)
      run(40, 1)
    }
    expect(auto.capped).toBe(true)
    expect(ticks).toBe(2160)
  })
})
it('holds independent left/right, brake and boost owners across rapid changes and resets', () => {
  const input = { steer: 0, throttle: 0, brake: 0, nitro: false }
  const controls = new DriverControls()
  controls.pointer(1, 'accelerate')
  controls.pointer(2, 'accelerate')
  controls.pointer(1)
  controls.pointer(3, 'nitro')
  for (let i = 0; i < 20; i++) {
    controls.pointer(4, i % 2 ? 'left' : 'right')
    controls.sample(input)
    expect(input).toEqual({ steer: i % 2 ? -1 : 1, throttle: 1, brake: 0, nitro: true })
    controls.pointer(4)
  }
  controls.pointer(2)
  controls.pointer(3)
  controls.pointer(4, 'left')
  controls.key('KeyS', true)
  controls.sample(input)
  expect(input).toEqual({ steer: -1, throttle: 0, brake: 1, nitro: false })
  controls.reset()
  controls.sample(input)
  expect(input).toEqual({ steer: 0, throttle: 0, brake: 0, nitro: false })
  controls.dispose()
})
it('shows a bounded first pedal response even at a tick boundary without changing moving or impact poses', () => {
  expect(launchBlend(0, 0.17, 0)).toBe(0.5)
  expect(launchBlend(0, -0.2, 0.5)).toBe(0.75)
  expect(launchBlend(0, 0.2, 1)).toBe(1)
  expect(launchBlend(0.15, 0.32, 0.2)).toBe(0.2)
  expect(launchBlend(0, 0, 0)).toBe(0)
  expect(launchBlend(0, 2, 0.25)).toBe(0.25)
})
