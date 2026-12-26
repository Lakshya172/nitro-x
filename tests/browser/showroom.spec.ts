import { expect, test, type Page } from '@playwright/test'

test.use({ reducedMotion: 'reduce' })
test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(15000)
})
async function open(page: Page) {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'APEX GT' })).toBeVisible({ timeout: 15000 })
}
test('Pages assets load and real WebGL frames respond to paint, drag and keyboard', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('response', (res) => {
    if (!new URL(res.url()).pathname.startsWith('/nitro-x/') || !res.ok()) errors.push(res.url())
  })
  await open(page)
  const canvas = page.locator('canvas')
  expect(
    await canvas.evaluate((el: HTMLCanvasElement) => {
      const gl = el.getContext('webgl2')
      return !!gl && !gl.isContextLost() && gl.getError() === gl.NO_ERROR
    }),
  ).toBe(true)
  // Capture the composited frame, avoiding a production preserveDrawingBuffer cost.
  const center = { clip: { x: 450, y: 330, width: 520, height: 240 } }
  const first = await page.screenshot(center)
  await page.getByRole('button', { name: 'Ion blue' }).click()
  await expect(page.getByRole('button', { name: 'Ion blue' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const blue = await page.screenshot(center)
  expect(first.equals(blue)).toBe(false)
  await page.mouse.move(560, 466)
  await page.mouse.down()
  await page.mouse.move(900, 490)
  await page.mouse.up()
  const rotated = await page.screenshot(center)
  expect(rotated.equals(blue)).toBe(false)
  await canvas.press('Home')
  expect((await page.screenshot(center)).equals(blue)).toBe(true)
  await page.getByRole('button', { name: 'Display settings' }).click()
  await page.getByRole('combobox').selectOption('low')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Reset camera' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('touch layouts and backing store follow rotation', async ({ browser }) => {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  await open(page)
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [320, 568],
    [768, 1024],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect
      .poll(() => page.locator('canvas').evaluate((el: HTMLCanvasElement) => [el.width, el.height]))
      .toEqual([Math.round(width * 1.25), Math.round(height * 1.25)])
    await expect(page.getByRole('heading')).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Graphite' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
  await page.getByRole('button', { name: 'Molten orange' }).tap()
  await expect(page.getByRole('button', { name: 'Molten orange' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.close()
})

test('unavailable WebGL offers a recovery path', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(target, canvas, args) {
        return args[0] === 'webgl2' ? null : Reflect.apply(target, canvas, args)
      },
    })
  })
  await page.goto('./')
  await expect(page.getByRole('status')).toContainText('WebGL 2 is unavailable')
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await expect(page.getByRole('heading')).toHaveCount(0)
})

test('context loss, restoration, page cache and final disposal', async ({ page }) => {
  await open(page)
  const canvas = page.locator('canvas')
  await canvas.evaluate((el: HTMLCanvasElement) => {
    const ext = el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    el.addEventListener(
      'webglcontextlost',
      () => {
        window.addEventListener('testrestore', () => ext.restoreContext(), { once: true })
      },
      { once: true },
    )
    ext.loseContext()
  })
  await expect(page.getByRole('status')).toContainText('Graphics connection lost')
  await page.evaluate(() => window.dispatchEvent(new Event('testrestore')))
  await expect(canvas).toHaveAttribute('data-rendered', 'true', { timeout: 15000 })
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
  )
  await expect(canvas).toHaveAttribute('data-rendered', 'true')
  const result = await canvas.evaluate((el: HTMLCanvasElement) => {
    const gl = el.getContext('webgl2')!
    let freed = 0
    const remove = gl.deleteBuffer.bind(gl)
    gl.deleteBuffer = (buffer) => {
      freed++
      remove(buffer)
    }
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    return { lost: gl.isContextLost(), freed }
  })
  expect(result.lost).toBe(true)
  expect(result.freed).toBeGreaterThan(0)
})

test('branding remains visible while the renderer loads and a failed import offers retry', async ({
  page,
}) => {
  const request = page.waitForRequest(/\/showroom-[^/]+\.js$/)
  let fail: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    fail = resolve
  })
  await page.route(/\/showroom-[^/]+\.js$/, async (route) => {
    await gate
    await route.abort()
  })
  await page.goto('./', { waitUntil: 'domcontentloaded' })
  await request
  await expect(page.getByRole('status')).toContainText('Initializing showroom')
  await expect(page.getByRole('status')).toContainText('NITRO-X')
  fail()
  await expect(page.getByRole('status')).toContainText('could not start')
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
})
