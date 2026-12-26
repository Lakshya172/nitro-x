import { chromium } from '@playwright/test'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = await preview({ preview: { host: '127.0.0.1', port: 4189, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' }).catch(async (e) => {
  await server.close()
  throw e
})
const fast = process.argv.includes('--rematches')
const quick = process.argv.includes('--short')
const inspect = async (page) => {
  const session = await page.context().newCDPSession(page)
  await session.send('HeapProfiler.collectGarbage')
  const { usedSize, backingStorageSize } = await session.send('Runtime.getHeapUsage')
  const { nodes, jsEventListeners } = await session.send('Memory.getDOMCounters')
  await session.detach()
  return { usedSize, backingStorageSize, nodes, jsEventListeners }
}
function summarize(frames, samples) {
  const sorted = frames.sort((a, b) => a - b)
  const mean = frames.reduce((a, b) => a + b, 0) / frames.length
  const output = {
    frames: frames.length,
    hz: 1000 / mean,
    mean,
    p95: sorted[Math.floor(0.95 * frames.length)],
    p99: sorted[Math.floor(0.99 * frames.length)],
    max: sorted.at(-1),
    spikes: frames.filter((t) => t > 33.34).length,
  }
  for (const key of [
    'stepMs',
    'worldMs',
    'botMs',
    'renderMs',
    'calls',
    'triangles',
    'geometries',
    'textures',
    'boosted',
    'released',
  ]) {
    const values = samples.map((s) => s[key])
    output[key] = [Math.min(...values), Math.max(...values)]
  }
  return output
}
try {
  console.log(browser.version())
  for (const [cars, boost, seconds] of fast
    ? [[4, true, 60]]
    : quick
      ? [[4, true, 9]]
      : [
          [1, false, 10],
          [2, false, 10],
          [3, false, 10],
          [4, false, 10],
          [4, true, 12],
          [4, true, 180],
        ]) {
    const page = await browser.newPage({ viewport: { width: 1360, height: 800 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 300))
    })
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    await page.goto('http://127.0.0.1:4189/nitro-x/')
    await page.waitForSelector('h1')
    if (fast)
      await page.evaluate(() => {
        // Exercise every physics tick. Compress presentation to six ticks per real frame.
        const raf = globalThis.requestAnimationFrame.bind(globalThis)
        globalThis.realFrame = raf
        let previous = -1,
          virtual = 0
        globalThis.requestAnimationFrame = (cb) =>
          raf((t) => {
            if (t !== previous) {
              virtual += 100
              previous = t
            }
            cb(virtual)
          })
      })
    if (cars === 1) await click('Test Drive')
    else {
      await click('Solo Race')
      await click(String(cars))
      await click(seconds === 180 ? '3 min' : '1 min')
      await click(boost ? 'Hard' : 'Medium')
      await click('Start race')
    }
    await page.waitForSelector('[data-speed]')
    const gpu = await page.locator('canvas').evaluate((el) => {
      const gl = el.getContext('webgl2')
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      globalThis.samples = []
      el.addEventListener('drive:sample', (e) => globalThis.samples.push(e.detail))
      el.addEventListener('drive:disposed', (e) => {
        globalThis.release = e.detail
      })
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unavailable'
    })
    console.log('GPU', gpu)
    for (let i = 0; i <= (fast ? 10 : 0); i++) {
      if (i) await click('Rematch')
      if (cars > 1)
        await page.waitForFunction(
          () => globalThis.document.querySelector('[data-countdown]').textContent === 'GO!',
        )
      else await page.waitForTimeout(1800)
      await page.evaluate(() => {
        globalThis.samples = []
        globalThis.frames = []
        const frame = globalThis.realFrame ?? globalThis.requestAnimationFrame.bind(globalThis)
        let last = 0
        const sample = (t) => {
          if (last) globalThis.frames.push(t - last)
          last = t
          globalThis.frameId = frame(sample)
        }
        globalThis.frameId = frame(sample)
      })
      await page.keyboard.down('w')
      if (boost) {
        await page.waitForFunction(
          () => Number(globalThis.document.querySelector('[data-speed]').textContent) > 48,
        )
        await page.keyboard.down('Space')
      }
      if (fast || seconds === 180)
        await page.getByRole('dialog', { name: 'Race results' }).waitFor({ timeout: 250000 })
      else await page.waitForTimeout(seconds * 1000 - (boost ? 1600 : 0))
      const [frames, samples] = await page.evaluate(() => {
        globalThis.cancelAnimationFrame(globalThis.frameId)
        return [globalThis.frames, globalThis.samples.filter((s) => s.tick > 0)]
      })
      await page.keyboard.up('w')
      await page.keyboard.up('Space')
      const stats = summarize(frames, samples)
      if (fast) {
        assert.equal(await page.locator('tbody tr').count(), cars)
        assert.equal(await page.locator('[data-time]').textContent(), '0:00')
        assert.equal(await page.locator('tr.player').count(), 1)
      }
      assert(samples.length > 0)
      console.log(
        JSON.stringify({
          cars,
          boost,
          seconds,
          accelerated: fast,
          i,
          ...stats,
          ...(await inspect(page)),
        }),
      )
      if (fast) assert.equal(stats.released[1], i)
      if (process.argv.includes('--capture') && seconds === 180)
        await page.screenshot({ path: 'docs/screenshots/results.jpg', quality: 92 })
    }
    if (fast || seconds === 180) await click('Main menu')
    else {
      await page.keyboard.press('Escape')
      await click(cars === 1 ? 'Return to showroom' : 'Return to menu')
    }
    await page.waitForSelector('h1')
    const released = await page.evaluate(() => globalThis.release)
    console.log(JSON.stringify({ released, after: await inspect(page) }))
    assert(released.world && released.geometries === 0 && released.textures === 0)
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
