// Separate browser contexts, Firebase emulators and real ICE + SCTP. No injected race data.
/* global window, document */
import { preview, createServer } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('.playwright')
const { chromium, webkit, firefox } = await import('@playwright/test')
const full = process.argv.includes('--full'),
  dev = process.argv.includes('--metrics')
const other = process.argv.includes('--firefox')
  ? firefox
  : process.argv.includes('--webkit')
    ? webkit
    : chromium
const mobile = process.argv.includes('--mobile')
const port = 4192
const options = { host: '127.0.0.1', strictPort: true, port }
const server = dev
  ? await createServer({ server: { ...options, hmr: false, watch: null } })
  : await preview({ preview: options })
if (dev) await server.listen()
const browsers = [],
  pages = [],
  errors = []
const count = full ? 4 : process.argv.includes('--three') ? 3 : 2
const press = (page, name) => page.getByRole('button', { name, exact: true }).click()
const shot = async (page, name) => {
  if (full && !dev && (!process.argv.includes('--results-only') || name === 'results'))
    await page.screenshot({
      path: 'docs/screenshots/p5-' + name + '.jpg',
      quality: 88,
      animations: 'disabled',
    })
}
async function start(i) {
  const engine = i ? other : chromium
  const browser = await engine.launch(
    engine === chromium && !process.env.CI ? { channel: 'chrome' } : {},
  )
  browsers.push(browser)
  const touch = mobile || i > 1
  const viewport = process.env.CI
    ? { width: 800, height: 450 }
    : touch
      ? { width: 844, height: 390 }
      : i
        ? { width: 960, height: 540 }
        : { width: 1280, height: 720 }
  const page = await browser.newPage({
    viewport,
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: 1,
  })
  pages[i] = page
  page.setDefaultTimeout(process.env.CI ? 45000 : 18000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.pcs = []
    window.samples = []
    window.metrics = []
    window.addEventListener('drive:sample', (e) => window.samples.push(e.detail), true)
    window.addEventListener('network:sample', (e) => window.metrics.push(e.detail))
    if (window.RTCPeerConnection) {
      const Native = window.RTCPeerConnection
      window.RTCPeerConnection = class extends Native {
        constructor(config) {
          super(config)
          window.pcs.push(this)
        }
      }
    }
  })
  if (!i && process.argv.includes('--blocked')) {
    await page.addInitScript(() => {
      if (window.RTCPeerConnection)
        window.RTCPeerConnection.prototype.createOffer = async () => {
          throw Error('Simulated ICE setup failure')
        }
    })
  }
  await page.goto('http://127.0.0.1:' + port + '/nitro-x/?emulator')
  if (process.env.CI) {
    // GitHub's Linux runner renders both WebGL scenes in software.
    await press(page, 'Display settings')
    await page.getByLabel('Graphics quality').selectOption('low')
    await press(page, 'Close')
  }
  await press(page, 'Private Race')
  await page.getByLabel('Driver name').fill(['Atlas', 'Blaze', 'Rio', 'Echo', 'Spare'][i])
  console.log(i, engine.name(), browser.version(), viewport)
  return page
}
async function check() {
  const host = await start(0)
  await shot(host, 'create')
  await press(host, 'Create private room')
  const code = await host.locator('[data-code]').textContent()
  await shot(host, 'waiting')
  for (let i = 1; i < count; i++) {
    const p = await start(i)
    await press(p, 'Join by code')
    await p.getByLabel('Room code').fill(code.toLowerCase())
    await shot(p, 'join')
    await press(p, 'Join room')
    if (other === webkit && !(await p.evaluate(() => !!window.RTCPeerConnection))) {
      await p.getByText('This browser needs WebRTC support.').waitFor()
      console.log('Unsupported WebRTC fallback verified. WebKit race unavailable.')
      return
    }
    await p.locator('.occupied').first().waitFor()
  }
  await host
    .locator('.occupied')
    .nth(count - 1)
    .waitFor()
  assert.ok(await host.getByRole('button', { name: 'Start race' }).isDisabled())
  if (full) {
    const denied = await start(count)
    await press(denied, 'Join by code')
    await denied.getByLabel('Room code').fill(code)
    await press(denied, 'Join room')
    await denied.getByText(/Room is full/).waitFor()
    await denied.close()
    pages.pop()
  }
  if (process.argv.includes('--blocked')) {
    await host.getByText(/No TURN relay/).waitFor()
    console.log('Negotiation failure path verified')
    return
  }
  await shot(host, 'grid')
  await press(host, '1 min')
  await shot(host, 'settings')
  await Promise.all(pages.map((p) => press(p, 'Ready')))
  await host
    .locator('.lit')
    .nth(count - 1)
    .waitFor()
  await shot(host, 'ready')
  if (full) await shot(pages[2], 'mobile-lobby')
  console.log('Connected and ready')
  await press(host, 'Start race')
  await Promise.all(
    pages.map((p) =>
      p
        .locator('[data-countdown]')
        .filter({ hasText: /^[123]$/ })
        .waitFor({ timeout: 45000 }),
    ),
  )
  if (process.argv.includes('--countdown')) {
    await press(pages[1], 'Pause')
    await press(pages[1], 'Return to menu')
    await host.getByText('Session ended').waitFor()
    console.log('Countdown departure ended the race')
    return
  }
  await shot(host, 'countdown')
  await shot(pages[1], 'guest-countdown')
  await Promise.all(
    pages.map((p) => p.locator('[data-countdown]').filter({ hasText: 'GO!' }).waitFor()),
  )
  const startTime = Date.now()
  const accelerate = async (p, i) => {
    if (mobile || i > 1) {
      const cdp = await p.context().newCDPSession(p)
      const touchPoints = await Promise.all(
        ['accelerate', 'nitro'].map(async (action, id) => {
          const rect = await p.locator('[data-action=' + action + ']').boundingBox()
          return { id, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
        }),
      )
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    } else {
      await p.keyboard.down('w')
      await p.keyboard.down('Space')
    }
  }
  await Promise.all(pages.map(accelerate))
  await Promise.all(
    pages.map((p) =>
      p.waitForFunction(
        () =>
          parseInt(document.querySelector('[data-speed]').textContent) > 5 &&
          parseInt(document.querySelector('[data-charge]').textContent) < 30,
      ),
    ),
  )
  await shot(host, 'race')
  if (full) await shot(pages[2], 'mobile-race')
  const guest = pages[1]
  const memory = () =>
    Promise.all(pages.map((p) => p.evaluate(() => performance.memory?.usedJSHeapSize)))
  const before = await memory()
  const counters = full
    ? await Promise.all(
        pages.map(async (p) => {
          const session = await p.context().newCDPSession(p)
          await session.send('Performance.enable')
          const read = async () =>
            (await session.send('Performance.getMetrics')).metrics.find(
              (m) => m.name === 'TaskDuration',
            ).value
          const start = await read()
          await p.evaluate(() => {
            window.intervals = []
            let last = 0
            const onFrame = (t) => {
              if (last) window.intervals.push(t - last)
              last = t
              if (!document.querySelector('.results')) window.requestAnimationFrame(onFrame)
            }
            window.requestAnimationFrame(onFrame)
          })
          return async () => (await read()) - start
        }),
      )
    : []
  console.log('Driving', before)
  await press(host, 'Pause')
  const left = await host.locator('[data-time]').textContent()
  await host.waitForFunction((t) => document.querySelector('[data-time]').textContent !== t, left)
  await press(host, 'Resume')
  await press(guest, 'Pause')
  await guest.getByText(/online race continues/).waitFor()
  await press(guest, 'Resume')
  await guest.evaluate(() => window.pcs.at(-1).close())
  await guest.locator('[data-connected=false]').waitFor()
  await shot(guest, 'interruption')
  await guest.locator('[data-connected=true]').waitFor()
  await shot(guest, 'reconnected')
  if (mobile || full) {
    await (mobile ? host : pages[2]).evaluate(() => {
      const a = document.querySelector('.network').getBoundingClientRect()
      const b = document.querySelector('.map').getBoundingClientRect()
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
        throw Error('Map occluded')
    })
  }
  console.log('Recovered')
  if (full) {
    await Promise.all(pages.map((p) => p.locator('.results').waitFor({ timeout: 110000 })))
    const standings = await Promise.all(pages.map((p) => p.locator('.results tbody').innerText()))
    assert.ok(standings.every((v) => v === standings[0]))
    console.log('Main thread seconds', await Promise.all(counters.map((read) => read())))
    console.log('Results', standings[0], Date.now() - startTime, 'ms', await memory())
    await shot(host, 'results')
    for (const page of pages) {
      console.log(
        await page.evaluate(() => {
          const samples = window.samples.slice(3),
            m = window.metrics.at(-1)
          const avg = (k) => samples.reduce((a, b) => a + b[k], 0) / samples.length
          const frame = samples.map((s) => 1000 / s.fps).sort((a, b) => a - b)
          const intervals = window.intervals.sort((a, b) => a - b)
          const pct = (q) => intervals[Math.floor(intervals.length * q)]
          return JSON.stringify({
            p50: pct(0.5),
            p95: pct(0.95),
            p99: pct(0.99),
            fps: avg('fps'),
            p95Window: frame[Math.floor(frame.length * 0.95)],
            render: avg('renderMs'),
            geometries: [samples[0]?.geometries, samples.at(-1)?.geometries],
            m,
          })
        }),
      )
      await press(page, 'Main menu')
      await page.waitForFunction(() => window.pcs.every((p) => p.signalingState === 'closed'))
    }
  } else {
    if (mobile) await guest.close()
    else await host.close()
    await (mobile ? host : guest).getByText('Session ended').waitFor({ timeout: 30000 })
  }
  assert.deepEqual(errors, [])
  console.log('Private browser checks passed')
}
try {
  await check()
} catch (e) {
  console.log(errors)
  for (const p of pages)
    if (p && !p.isClosed())
      console.log(
        (await p.locator('body').innerText()).slice(0, 350),
        await p.evaluate(() => window.pcs.map((pc) => [pc.connectionState, pc.signalingState])),
      )
  throw e
} finally {
  await Promise.all(browsers.map((b) => b.close()))
  await server.close()
}
