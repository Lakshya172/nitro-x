import { test, expect, type Page } from '@playwright/test'
test.use({ reducedMotion: 'reduce', viewport: { width: 800, height: 450 } })
test.setTimeout(120000)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function start(page: Page) {
  await page.goto('./')
  await button(page, 'Solo Race').click({ timeout: 20000 })
  const setup = page.getByRole('dialog', { name: 'Solo Race' })
  await expect(setup.getByLabel('Circuit')).toHaveValue('neon-city-01')
  for (const minutes of [10, 5, 3, 1]) {
    const choice = button(page, minutes + ' min')
    await choice.click()
    await expect(choice).toHaveAttribute('aria-pressed', 'true')
  }
  await button(page, 'Hard').click()
  await setup.getByLabel('Graphics').selectOption('low')
  await setup.getByRole('button', { name: 'Polar white' }).click()
  await button(page, 'Start race').click()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 30000 })
  await expect(page.locator('[data-rival]')).toHaveCount(3)
}
test('solo grid, boost, interruption, graphics, restart and disposal', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await start(page)
  const time = page.locator('[data-time]'),
    charge = page.locator('[data-charge]')
  await expect(time).toHaveText('1:00')
  await expect(page.locator('[data-speed]')).toHaveText('000')
  await page.keyboard.down('w')
  await expect(page.locator('[data-speed]')).not.toHaveText('000', { timeout: 30000 })
  await page.keyboard.down('Space')
  await expect(charge).not.toHaveText('30%', { timeout: 10000 })
  await page.keyboard.press('Escape')
  const frozen = await Promise.all([time.textContent(), charge.textContent()])
  await page.keyboard.up('w')
  await page.keyboard.up('Space')
  await page.getByLabel('Graphics quality').selectOption('balanced')
  await page.waitForTimeout(550)
  expect(await Promise.all([time.textContent(), charge.textContent()])).toEqual(frozen)
  await button(page, 'Restart race').click()
  await expect(charge).toHaveText('30%')
  await expect(time).toHaveText('1:00')
  await page.locator('canvas').evaluate((el) => {
    const ext = (el as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!
    window.addEventListener('restore', () => ext.restoreContext(), { once: true })
    el.addEventListener('drive:disposed', (event) => {
      const d = (event as CustomEvent).detail
      document.body.dataset.free = String(
        d.world && d.released === 1 && !d.geometries && !d.textures,
      )
    })
    ext.loseContext()
  })
  await expect(page.getByRole('status')).toContainText('connection lost')
  await page.evaluate(() => window.dispatchEvent(new Event('restore')))
  await expect(button(page, 'Resume')).toBeVisible({ timeout: 20000 })
  await button(page, 'Return to menu').click()
  await expect(page.locator('body')).toHaveAttribute('data-free', 'true')
  await expect(button(page, 'Polar white')).toHaveAttribute('aria-pressed', 'true', {
    timeout: 20000,
  })
  expect(errors).toEqual([])
})
test.describe('touch race', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } })
  test('steer, throttle and nitro work together and clear on cancellation', async ({ page }) => {
    await start(page)
    const cdp = await page.context().newCDPSession(page)
    // Capture the simultaneous state on the rendered frame. With software WebGL
    // a later automation round-trip can miss the whole 1.2 second boost.
    await page.evaluate(() => {
      const marker = document.querySelector<HTMLElement>('[data-position]')!
      const y = () => new DOMMatrix(marker.style.transform).m42
      const start = y()
      const observe = new MutationObserver(() => {
        if (
          document.querySelector('[data-nitro]')!.classList.contains('firing') &&
          Number(document.querySelector('[data-speed]')!.textContent) > 6 &&
          y() > start + 0.01
        ) {
          document.body.dataset.combined = 'true'
          observe.disconnect()
        }
      })
      observe.observe(marker, { attributes: true, attributeFilter: ['style'] })
    })
    const touchPoints = []
    for (const name of ['Accelerate', 'Steer right', 'Nitro']) {
      const b = button(page, name)
      await expect(b).toBeInViewport({ ratio: 1 })
      const rect = (await b.boundingBox())!
      touchPoints.push({
        id: touchPoints.length + 1,
        x: rect.x + rect.width / 2,
        y: rect.y + rect.height / 2,
      })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    }
    await expect(page.locator('body')).toHaveAttribute('data-combined', 'true', { timeout: 35000 })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await expect(page.locator('[data-nitro]')).not.toHaveClass(/firing/)
    await button(page, 'Pause').tap()
    await expect(button(page, 'Resume')).toBeInViewport()
    await button(page, 'Resume').tap()
    await expect(button(page, 'Brake')).toBeInViewport()
    await expect(page.locator('[data-nitro]')).not.toHaveClass(/firing/)
  })
})
