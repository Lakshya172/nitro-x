import { chromium } from '@playwright/test'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = await preview({
  build: { outDir: process.env.BENCH_DIST ?? 'dist' },
  preview: { host: '127.0.0.1', port: 4189, strictPort: true },
})
const browser = await chromium.launch({ channel: 'chrome' }).catch(async (e) => {
  await server.close()
  throw e
})
const fast = process.argv.includes('--rematches')
const endurance = process.argv.includes('--endurance')
const matrix = process.argv.includes('--matrix')
const quick = process.argv.includes('--short')
// Count live wrappers by own properties so minification cannot rename constructors.
// Only aggregate counts leave the process. Snapshots are taken outside the frame sample.
async function retained(page, round) {
  const session = await page.context().newCDPSession(page)
  let chunks = ''
  session.on('HeapProfiler.addHeapSnapshotChunk', (e) => {
    chunks += e.chunk
  })
  await session.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false })
  await session.detach()
  const {
    nodes,
    edges,
    strings,
    snapshot: { meta },
  } = JSON.parse(chunks)
  const ns = meta.node_fields.length,
    es = meta.edge_fields.length
  const ec = meta.node_fields.indexOf('edge_count'),
    prop = meta.edge_types[0].indexOf('property')
  const shapes = {
    race: ['fleet', 'racers', 'pickups'],
    racer: ['car', 'progress', 'charge'],
    fleet: ['world', 'cars', 'tick'],
  }
  const counts = {
    round,
    race: 0,
    racer: 0,
    fleet: 0,
    objects: 0,
    closures: 0,
    arrays: 0,
    codeBytes: 0,
  }
  let ptr = 0
  for (let n = 0; n < nodes.length; n += ns) {
    const kind = meta.node_types[0][nodes[n]]
    const end = ptr + es * nodes[n + ec]
    if (kind === 'code') counts.codeBytes += nodes[n + meta.node_fields.indexOf('self_size')]
    if (kind === 'closure') counts.closures++
    if (kind === 'array') counts.arrays++
    if (kind === 'object') {
      counts.objects++
      const keys = []
      for (; ptr < end; ptr += es) if (edges[ptr] === prop) keys.push(strings[edges[ptr + 1]])
      for (const [name, fields] of Object.entries(shapes))
        if (fields.every((f) => keys.includes(f))) counts[name]++
    }
    ptr = end
  }
  console.log('snapshot', JSON.stringify(counts))
  const active = round !== 'exit'
  assert.equal(counts.race, active ? 1 : 0)
  assert.equal(counts.fleet, active ? 1 : 0)
  assert.equal(counts.racer, active ? 4 : 0)
}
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
    p50: sorted[Math.floor(0.5 * frames.length)],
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
    if (!samples.length) break
    const values = samples.map((s) => s[key])
    output[key] = [Math.min(...values), Math.max(...values)]
  }
  return output
}
try {
  console.log(browser.version())
  for (const [cars, boost, seconds] of fast
    ? [[4, true, 60]]
    : endurance
      ? [[4, true, 600]]
      : quick
        ? [[4, true, 9]]
        : [
            [1, false, 10],
            [2, false, 10],
            [3, false, 10],
            [4, false, 10],
            [4, true, 12],
            ...(matrix ? [] : [[4, true, 180]]),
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
    if (cars === 1) {
      await click('Display settings')
      await page.getByLabel('Graphics quality').selectOption('high')
      await click('Close')
    }
    let loadStart = performance.now()
    if (cars === 1) await click('Test Drive')
    else {
      await click('Solo Race')
      await click(String(cars))
      await click(seconds === 600 ? '10 min' : seconds === 180 ? '3 min' : '1 min')
      await click(boost ? 'Hard' : 'Medium')
      await page.getByLabel('Graphics').selectOption('high')
      loadStart = performance.now()
      await click('Start race')
    }
    await page.waitForSelector('[data-speed]')
    console.log('entry ms', performance.now() - loadStart)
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
        globalThis.sectors = {}
        const sector = globalThis.document.querySelector('[data-sector]')
        const frame = globalThis.realFrame ?? globalThis.requestAnimationFrame.bind(globalThis)
        let last = 0
        const sample = (t) => {
          if (last) {
            globalThis.frames.push(t - last)
            const key = sector.textContent
            const bucket = (globalThis.sectors[key] ??= [])
            bucket.push(t - last)
          }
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
      if (fast || seconds >= 180)
        await page
          .getByRole('dialog', { name: 'Race results' })
          .waitFor({ timeout: (seconds + 90) * 1000 })
      else await page.waitForTimeout(seconds * 1000 - (boost ? 1600 : 0))
      const [frames, samples, sectors] = await page.evaluate(() => {
        globalThis.cancelAnimationFrame(globalThis.frameId)
        return [globalThis.frames, globalThis.samples.filter((s) => s.tick > 0), globalThis.sectors]
      })
      await page.keyboard.up('w')
      await page.keyboard.up('Space')
      if (seconds >= 12 && !fast) {
        for (const [key, values] of Object.entries(sectors)) {
          const { hz, p50, p95, p99, max, spikes, frames } = summarize(values, [])
          console.log(key, JSON.stringify({ hz, p50, p95, p99, max, spikes, frames }))
        }
        if (endurance)
          for (const subset of [frames.slice(0, 1800), frames.slice(-1800)])
            console.log('window', JSON.stringify(summarize(subset, [])))
      }
      const stats = summarize(frames, samples)
      if (fast || endurance) {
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
      if (endurance) assert.equal(stats.boosted[1], 4)
      if (fast && process.argv.includes('--heap') && [0, 5, 10].includes(i)) await retained(page, i)
      if (process.argv.includes('--capture') && seconds === 180)
        await page.screenshot({ path: 'docs/screenshots/results.jpg', quality: 92 })
    }
    if (fast || seconds >= 180) await click('Main menu')
    else {
      await page.keyboard.press('Escape')
      await click(cars === 1 ? 'Return to showroom' : 'Return to menu')
    }
    await page.waitForSelector('h1')
    const released = await page.evaluate(() => globalThis.release)
    console.log(JSON.stringify({ released, after: await inspect(page) }))
    assert(released.world && released.geometries === 0 && released.textures === 0)
    if (fast && process.argv.includes('--heap')) await retained(page, 'exit')
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
