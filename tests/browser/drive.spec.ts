import { test, expect, type Page } from '@playwright/test'

test.use({ reducedMotion: 'reduce', viewport: { width: 864, height: 486 } })
const showroom = (page: Page) => page.getByRole('button', { name: 'Test Drive' })
async function enter(page: Page) {
  await showroom(page).click({ timeout: 20000 })
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20000 })
}
const speed = (page: Page) => page.locator('[data-speed]').evaluate((el) => Number(el.textContent))

test('Pages loads physics only on demand, drives, pauses, brakes and releases both modes', async ({
  page,
}) => {
  test.setTimeout(100000)
  const errors: string[] = [],
    chunks: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (res) => {
    const url = new URL(res.url())
    if (!url.pathname.startsWith('/nitro-x/') || !res.ok()) errors.push(url.pathname)
    if (/\/(drive|rapier)-/.test(url.pathname)) chunks.push(url.pathname)
  })
  await page.goto('./')
  await page.getByRole('button', { name: 'Ion blue' }).click({ timeout: 20000 })
  expect(chunks).toHaveLength(0)
  await enter(page)
  for (const name of ['drive', 'rapier'])
    expect(chunks.some((path) => path.includes('/' + name + '-'))).toBe(true)
  await page.keyboard.down('ArrowUp')
  await page.keyboard.down('KeyD')
  await expect.poll(() => speed(page), { timeout: 12000 }).toBeGreaterThan(15)
  await page.keyboard.up('KeyD')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  const frozen = await speed(page)
  await page.waitForTimeout(250)
  expect(await speed(page)).toBe(frozen)
  await page.keyboard.up('ArrowUp')
  await page.keyboard.press('Escape')
  await page.keyboard.down('s')
  await expect.poll(() => speed(page)).toBeLessThan(frozen)
  await expect(page.locator('[data-gear]')).toHaveText('R', { timeout: 10000 })
  await page.keyboard.up('s')
  await page.keyboard.press('r')
  await expect(page.locator('[data-speed]')).toHaveText('000')
  await page.keyboard.down('w')
  await expect.poll(() => speed(page)).toBeGreaterThan(2)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.getByText('Resume').click()
  const atResume = await speed(page)
  await page.waitForTimeout(400)
  expect(await speed(page)).toBeLessThanOrEqual(atResume)
  await page.keyboard.up('w')
  for (let i = 0; i < 2; i++) {
    if (i) await enter(page)
    await page.locator('canvas').evaluate((el: HTMLCanvasElement) => {
      const gl = el.getContext('webgl2')!
      el.addEventListener(
        'drive:disposed',
        (event) => {
          const { world, geometries, textures } = (event as CustomEvent).detail
          document.body.dataset.released = String(
            world && gl.isContextLost() && geometries === 0 && textures === 0,
          )
        },
        { once: true },
      )
      delete document.body.dataset.released
    })
    await page.getByRole('button', { name: 'Pause' }).click()
    await page.getByText('Return to showroom').click()
    await expect(page.locator('body')).toHaveAttribute('data-released', 'true')
    await expect(showroom(page)).toBeVisible({ timeout: 15000 })
    await expect(page.getByRole('button', { name: 'Ion blue' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  }
  expect(errors).toEqual([])
})

test('touch steering and accelerator work together, cancellation and rotation clear the pedals', async ({
  browser,
}) => {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
    reducedMotion: 'reduce',
  })
  await page.goto('http://127.0.0.1:4173/nitro-x/')
  await enter(page)
  const session = await page.context().newCDPSession(page)
  async function point(name: string, id: number) {
    const b = (await page.getByRole('button', { name }).boundingBox())!
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, id }
  }
  const gas = await point('Accelerate', 1)
  const left = await point('Steer left', 2)
  const marker = page.locator('[data-position]')
  const horizontal = () =>
    marker.evaluate((el: HTMLElement) => new DOMMatrix(el.style.transform).m42)
  const start = await horizontal()
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gas] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gas, left] })
  await expect.poll(() => speed(page), { timeout: 10000 }).toBeGreaterThan(10)
  await expect.poll(horizontal, { timeout: 10000 }).toBeLessThan(start - 0.1)
  await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  const off = await speed(page)
  await page.waitForTimeout(550)
  expect(await speed(page)).toBeLessThanOrEqual(off)
  await page.getByRole('button', { name: 'Reset vehicle' }).tap()
  await expect(page.locator('[data-speed]')).toHaveText('000')
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [gas] })
  await expect.poll(() => speed(page)).toBeGreaterThan(2)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => window.dispatchEvent(new Event('orientationchange')))
  await expect(page.getByText('Rotate for a wider view')).toBeInViewport()
  const after = await speed(page)
  await page.waitForTimeout(550)
  expect(await speed(page)).toBeLessThanOrEqual(after)
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.getByRole('button', { name: 'Pause' }).tap()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.close()
})

test('lost WebGL restores the paused drive and focus loss requires explicit resume', async ({
  page,
}) => {
  await page.goto('./')
  await enter(page)
  await page.locator('canvas').evaluate((el: HTMLCanvasElement) => {
    const ext = el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    window.addEventListener('restore', () => ext.restoreContext(), { once: true })
    ext.loseContext()
  })
  await expect(page.getByRole('status')).toContainText('connection lost')
  await page.evaluate(() => window.dispatchEvent(new Event('restore')))
  await expect(page.getByText('Resume')).toBeVisible({ timeout: 15000 })
  await page.getByText('Resume').click()
  await expect(page.locator('[data-speed]')).toHaveText('000')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(page.getByText('Resume')).toBeVisible()
})

test.describe('Neon City display settings', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 640, height: 360 } })
  test('route follows the circuit and all four tiers resize a paused session in place', async ({
    page,
  }) => {
    await page.goto('./')
    await enter(page)
    await expect(page.locator('[data-sector]')).toHaveText('Launch District')
    const route = await page.locator('[data-route]').getAttribute('d')
    expect(route).toMatch(/^M.*Z$/)
    expect(route!.split('L').length).toBeGreaterThan(900)
    const canvas = await page.locator('canvas').elementHandle()
    await page.getByRole('button', { name: 'Pause' }).click()
    const quality = page.getByRole('combobox')
    for (const [name, width] of [
      ['low', 640],
      ['balanced', 800],
      ['high', 960],
      ['ultra', 1280],
    ] as const) {
      await quality.selectOption(name)
      await expect
        .poll(() =>
          canvas!.evaluate((el) => (el.isConnected ? (el as HTMLCanvasElement).width : 0)),
        )
        .toBe(width)
      await expect(page.getByRole('dialog')).toBeVisible()
    }
    await page.getByText('Resume').click()
    await expect(page.locator('[data-speed]')).toHaveText('000')
    await page.keyboard.press('Escape')
    await page.getByText('Return to showroom').click()
    await page.getByRole('button', { name: 'Display settings' }).click()
    await expect(quality).toHaveValue('ultra')
  })
})
