// Desktop browser engine coverage. Viewport/touch profiles never identify physical hardware.
import { preview } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('.playwright')
const { chromium, firefox, webkit } = await import('@playwright/test')
const server = await preview({ preview: { host: '127.0.0.1', port: 4187, strictPort: true } })
const profiles = [
  [chromium, 'chrome', 1360, 800],
  [chromium, 'msedge', 1280, 720],
  [firefox, undefined, 1280, 720],
  [chromium, 'chrome', 844, 390],
  [chromium, 'chrome', 1024, 768],
  [webkit, undefined, 844, 390],
  [webkit, undefined, 1024, 768],
]
try {
  for (const [engine, channel, width, height] of profiles) {
    let browser
    const touch = width < 1200
    const log = { engine: channel ?? engine.name(), width, height, touch }
    try {
      browser = await engine.launch({ channel })
      log.version = browser.version()
      const page = await browser.newPage({
        viewport: { width, height },
        isMobile: touch,
        hasTouch: touch,
        deviceScaleFactor: touch ? 2 : 1,
      })
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      const press = (label) => {
        const button = page.getByRole('button', { name: label, exact: true })
        return touch ? button.tap() : button.click()
      }
      await page.goto('http://127.0.0.1:4187/nitro-x/')
      await page.waitForSelector('h1, .cover p')
      Object.assign(
        log,
        await page.evaluate(() => ({
          gl: !!globalThis.document.querySelector('canvas').getContext('webgl2'),
          fullscreen: !!globalThis.document.fullscreenEnabled,
          orientation: typeof globalThis.screen.orientation?.lock,
          touchPoints: globalThis.navigator.maxTouchPoints,
        })),
      )
      if (!log.gl) {
        assert.match(await page.locator('.cover p').innerText(), /WebGL 2/)
        assert(await page.getByRole('button', { name: 'Retry' }).isVisible())
        log.result = 'WebGL unavailable, fallback verified'
        continue
      }
      await press('Solo Race')
      await press('Start race')
      await page.waitForSelector('[data-speed]')
      log.pads = await page.getByRole('button', { name: 'Accelerate' }).isVisible()
      if (touch) {
        assert(log.pads)
        await press('Steer left')
      }
      await page.keyboard.down('w')
      await page.waitForFunction(
        () => Number(globalThis.document.querySelector('[data-speed]').textContent) > 8,
      )
      await page.keyboard.up('w')
      await press('Pause')
      await page.getByLabel('Graphics quality').selectOption('low')
      await page.setViewportSize({ width: height, height: width })
      await press('Resume')
      await page.setViewportSize({ width, height })
      await press('Pause')
      await press('Return to menu')
      await page.waitForSelector('h1')
      assert.deepEqual(errors, [])
      log.result = 'drove, rotated, paused, resumed, returned'
    } catch (e) {
      log.error = e.message.slice(0, 400)
      process.exitCode = 1
    } finally {
      console.log(JSON.stringify(log))
      await browser?.close()
    }
  }
} finally {
  await server.close()
}
