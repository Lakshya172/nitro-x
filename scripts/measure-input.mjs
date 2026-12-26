import { chromium } from '@playwright/test'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: 'chrome' })
const server = await preview({
  build: { outDir: process.env.BENCH_DIST ?? 'dist' },
  preview: { host: '127.0.0.1', port: 4188, strictPort: true },
})
try {
  console.log(browser.version())
  for (const touch of [false, true]) {
    const viewport = touch ? { width: 844, height: 390 } : { width: 1360, height: 800 }
    const page = await browser.newPage({
      viewport,
      isMobile: touch,
      hasTouch: touch,
      reducedMotion: 'reduce',
      deviceScaleFactor: touch ? 2 : 1,
    })
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    await page.goto('http://127.0.0.1:4188/nitro-x/')
    await page.waitForSelector('h1')
    await click('Display settings')
    await page.getByLabel('Graphics quality').selectOption(touch ? 'balanced' : 'high')
    await click('Close')
    for (let run = 0; run < 3; run++) {
      await click('Solo Race')
      await page.getByLabel('Graphics').selectOption(touch ? 'balanced' : 'high')
      const start = performance.now()
      await click('Start race')
      await page.waitForSelector('[data-speed]')
      console.log('race entry', touch, run, performance.now() - start)
      await page.keyboard.press('Escape')
      await click('Return to menu')
      await page.waitForSelector('h1')
    }
    await click('Test Drive')
    await page.waitForSelector('[data-speed]')
    const cdp = await page.context().newCDPSession(page)
    const response = []
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('r')
      await page.waitForFunction(
        () => globalThis.document.querySelector('[data-speed]').textContent === '000',
      )
      await page.waitForTimeout(100 + ((i * 7) % 27))
      await page.evaluate((touch) => {
        const gauge = globalThis.document.querySelector('[data-speed]')
        const marker = globalThis.document.querySelector('[data-position]')
        globalThis.inputResult = new Promise((resolve) => {
          globalThis.addEventListener(
            touch ? 'pointerdown' : 'keydown',
            () => {
              const dispatch = performance.now()
              const start = marker.style.transform
              // Mutation delivery follows the synchronous scene submission in the game frame.
              let speedMs
              const observer = new globalThis.MutationObserver(() => {
                if (!speedMs && Number(gauge.textContent) > 0)
                  speedMs = performance.now() - dispatch
                if (speedMs && marker.style.transform !== start) {
                  observer.disconnect()
                  resolve({ speedMs, poseMs: performance.now() - dispatch })
                }
              })
              observer.observe(marker, { attributes: true })
              observer.observe(gauge, { childList: true })
              globalThis.setTimeout(() => {
                observer.disconnect()
                resolve(null)
              }, 1500)
            },
            { once: true, capture: true },
          )
        })
      }, touch)
      if (touch) {
        const b = await page.locator('[data-action=accelerate]').boundingBox()
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }],
        })
      } else await page.keyboard.down('w')
      const result = await page.evaluate(() => globalThis.inputResult)
      assert(result, 'No positive speed and changed interpolated pose')
      response.push(result)
      if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      else await page.keyboard.up('w')
    }
    for (const key of ['speedMs', 'poseMs']) {
      const sorted = response.map((v) => v[key]).sort((a, b) => a - b)
      console.log({ touch, key, p50: sorted[12], p95: sorted[23], max: sorted[24] })
    }
    await page.keyboard.press('Escape')
    await click('Return to showroom')
    await page.waitForSelector('h1')
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
