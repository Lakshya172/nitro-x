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
  await page.goto('http://127.0.0.1:4189/nitro-x/')
  await page.locator('h1').waitFor({ timeout: 15000 })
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
} finally {
  await browser.close()
  await server.close()
}
