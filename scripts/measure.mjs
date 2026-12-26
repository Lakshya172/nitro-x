import { chromium } from '@playwright/test'
import { preview } from 'vite'
const server = await preview({ preview: { host: '127.0.0.1', port: 4189, strictPort: true } })
const browser = await chromium.launch({ channel: 'chrome' }).catch(async (error) => {
  await server.close()
  throw error
})
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 800 } })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  const devtools = await page.context().newCDPSession(page)
  const start = performance.now()
  await page.goto('http://127.0.0.1:4189/nitro-x/')
  await page.locator('h1').waitFor({ timeout: 15000 })
  console.log('Showroom startup ms', performance.now() - start)
  console.log(
    await page.evaluate(() => {
      const gl = globalThis.document.querySelector('canvas').getContext('webgl2')
      const info = gl?.getExtension('WEBGL_debug_renderer_info')
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'Renderer name unavailable'
    }),
  )

  await page.getByRole('button', { name: 'Display settings' }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await page.waitForTimeout(2000)
  console.log(
    browser.version(),
    await page.evaluate(async () => {
      const samples = []
      let then = 0,
        start = 0
      return await new Promise((resolve) => {
        function measure(now) {
          if (!start) start = now
          if (then) samples.push(now - then)
          then = now
          if (now - start < 5000) globalThis.requestAnimationFrame(measure)
          else {
            samples.sort((a, b) => a - b)
            resolve({
              intervals: samples.length,
              ms: now - start,
              rate: (samples.length * 1000) / (now - start),
              p50: samples[Math.floor(samples.length * 0.5)],
              p95: samples[Math.floor(samples.length * 0.95)],
              max: samples.at(-1),
            })
          }
        }
        globalThis.requestAnimationFrame(measure)
      })
    }),
  )
  const switchesOnly = process.argv.includes('--switches-only')
  for (let cycle = 1; cycle <= (switchesOnly ? 20 : 5); cycle++) {
    const entry = performance.now()
    await page.getByRole('button', { name: 'Test Drive' }).click()
    await page.locator('[data-speed]').waitFor()
    const readyMs = performance.now() - entry
    await page.locator('canvas').evaluate((el) => {
      globalThis.release = undefined
      globalThis.driveMetrics = []
      el.addEventListener('drive:sample', (e) => globalThis.driveMetrics.push(e.detail))
      el.addEventListener('drive:disposed', (e) => {
        globalThis.release = e.detail
      })
    })
    await page.waitForTimeout(switchesOnly ? 500 : 1800)
    if (!switchesOnly && cycle <= 2) {
      const duration = cycle === 1 ? 9000 : 35000
      await page.keyboard.down('w')
      const frames = await page.evaluate(
        (duration) =>
          new Promise((resolve) => {
            let initial = 0,
              last = 0
            const deltas = []
            function sample(time) {
              if (!initial) initial = time
              if (last) deltas.push(time - last)
              last = time
              if (time - initial < duration) globalThis.requestAnimationFrame(sample)
              else {
                deltas.sort((a, b) => a - b)
                resolve({
                  rate: (1000 * deltas.length) / (time - initial),
                  mean: (time - initial) / deltas.length,
                  p99: deltas[Math.floor(deltas.length * 0.99)],
                  spikes: deltas.filter((x) => x > 33.34).length,
                  median: deltas[Math.floor(deltas.length * 0.5)],
                  p95: deltas[Math.floor(deltas.length * 0.95)],
                  max: deltas.at(-1),
                })
              }
            }
            globalThis.requestAnimationFrame(sample)
          }),
        duration,
      )
      await page.keyboard.up('w')
      console.log('Acceleration frame intervals', frames)
      console.log('Renderer samples', await page.evaluate(() => globalThis.driveMetrics.slice(1)))
    }
    await page.keyboard.press('Escape')
    const back = performance.now()
    await page.getByText('Return to showroom').click()
    await page.locator('h1').filter({ hasText: 'APEX' }).waitFor()
    const backMs = performance.now() - back
    await page.waitForTimeout(350)
    await devtools.send('HeapProfiler.collectGarbage')
    const { usedSize, backingStorageSize } = await devtools.send('Runtime.getHeapUsage')
    console.log({
      cycle,
      readyMs,
      physicsInit: await page.evaluate(
        () => globalThis.performance.getEntriesByName('physics-init').at(-1)?.duration,
      ),
      grounds: await page.evaluate(
        () => globalThis.performance.getEntriesByName('grounds').at(-1)?.duration,
      ),
      backMs,
      heapBytes: usedSize,
      dom: await devtools.send('Memory.getDOMCounters'),
      backingStorageSize,
      released: await page.evaluate(() => globalThis.release),
    })
  }
} finally {
  await browser.close()
  await server.close()
}
