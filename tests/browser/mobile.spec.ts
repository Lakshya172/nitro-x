import { test, expect, type Page } from '@playwright/test'
test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 844, height: 390 },
  reducedMotion: 'reduce',
})
test.setTimeout(150000)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function race(page: Page) {
  await page.goto('./')
  await button(page, 'Solo Race').tap({ timeout: 25000 })
  await expect(page.getByLabel('Graphics')).toHaveValue('automatic')
  await button(page, 'Start race').tap()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 30000 })
}
test('pointer ownership, drag-out, rapid changes, simultaneous braking, focus and page restoration', async ({
  page,
}) => {
  await race(page)
  const cdp = await page.context().newCDPSession(page)
  const held = page.locator('[data-held]')
  const point = async (name: string, id: number) => {
    const rect = (await button(page, name).boundingBox())!
    return { id, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
  }
  type Point = Awaited<ReturnType<typeof point>>
  const send = (type: 'touchStart' | 'touchMove' | 'touchCancel', ...touchPoints: Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const gas = await point('Accelerate', 1),
    left = await point('Steer left', 2),
    right = await point('Steer right', 3),
    brake = await point('Brake', 4),
    boost = await point('Nitro', 5)
  await send('touchStart', gas)
  await send('touchStart', gas, left)
  await expect(held).toHaveCount(2)
  await send('touchMove', gas, { ...left, y: left.y - 100 })
  await expect(held).toHaveCount(1)
  await expect(button(page, 'Accelerate')).toHaveAttribute('data-held', '')
  await send('touchCancel')
  for (const [first, second] of [
    [gas, right],
    [gas, boost],
    [brake, left],
    [brake, right],
  ] as const) {
    await send('touchStart', first)
    await send('touchStart', first, second)
    await expect(held).toHaveCount(2)
    await send('touchCancel')
    await expect(held).toHaveCount(0)
  }
  await send('touchStart', gas)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(held).toHaveCount(0)
  await send('touchCancel')
  await expect(button(page, 'Resume')).toBeFocused()
  await button(page, 'Resume').tap()
  await send('touchStart', left)
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
  )
  await expect(held).toHaveCount(0)
  const frozen = await page.locator('[data-time]').textContent()
  await send('touchCancel')
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  )
  await expect(button(page, 'Resume')).toBeVisible()
  await expect(page.locator('[data-time]')).toHaveText(frozen!)
  await button(page, 'Resume').tap()
  await expect(held).toHaveCount(0)
  await send('touchStart', right)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(held).toHaveCount(0)
  await send('touchCancel')
})
test('dynamic heights, notched landscape, portrait and tablet keep controls and HUD separate', async ({
  page,
}) => {
  await race(page)
  for (const [width, height, inset, top, bottom] of [
    [844, 390, 46, 0, 21],
    [844, 340, 46, 0, 21],
    [568, 320, 0, 0, 0],
    [640, 320, 32, 0, 12],
    [320, 568, 0, 0, 0],
    [390, 844, 0, 47, 34],
    [768, 1024, 0, 24, 20],
    [1024, 768, 0, 20, 20],
    [932, 430, 54, 0, 21],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.evaluate(
      ({ inset, top, bottom }) => {
        const css = document.documentElement.style
        for (const [key, value] of Object.entries({ left: inset, right: inset, top, bottom }))
          css.setProperty('--safe-' + key, value + 'px')
      },
      { inset, top, bottom },
    )
    await expect
      .poll(() => page.locator('canvas').evaluate((el) => [el.clientWidth, el.clientHeight]))
      .toEqual([width, height])
    const problems = await page.evaluate(
      ({ inset, top, bottom }) => {
        const out: string[] = []
        const boxes = Array.from(
          document.querySelectorAll(
            '.telemetry button,.map,.raceTime,.standing,.speedometer,[data-nitro]',
          ),
          (el) => ({
            name: el.getAttribute('aria-label') || el.className || 'charge',
            box: el.getBoundingClientRect(),
            control: el.tagName === 'BUTTON',
          }),
        )
        for (const [i, { box: b, name, control }] of boxes.entries()) {
          if (
            b.top < top ||
            b.bottom > innerHeight - bottom + 0.5 ||
            b.left < inset ||
            b.right > innerWidth - inset + 0.5
          )
            out.push('bounds ' + name)
          if (control && (b.width < 44 || b.height < 44)) out.push('size ' + name)
          for (const other of boxes.slice(i + 1)) {
            const c = other.box
            if (
              b.left < c.right - 1 &&
              b.right > c.left + 1 &&
              b.top < c.bottom - 1 &&
              b.bottom > c.top + 1
            )
              out.push(name + ' overlaps ' + other.name)
          }
        }
        return out
      },
      { inset, top, bottom },
    )
    expect.soft(problems, width + 'x' + height).toEqual([])
    if (height > width) await expect(page.locator('.tip')).toBeVisible()
  }
})
test('repeated restarts keep a single view, fresh clock and explicit graphics override', async ({
  page,
}) => {
  await race(page)
  const canvas = await page.locator('canvas').elementHandle()
  for (let i = 0; i < 3; i++) {
    await button(page, 'Pause').tap()
    const quality = page.getByLabel('Graphics quality')
    if (!i) await quality.selectOption('low')
    await expect(quality).toHaveValue('low')
    await button(page, 'Restart race').tap()
    await expect(page.locator('[data-time]')).toHaveText('3:00')
    await expect(page.locator('[data-charge]')).toHaveText('30%')
    await expect(page.locator('[data-held]')).toHaveCount(0)
    await expect(page.locator('canvas')).toHaveAttribute('data-reduction', '0')
    expect(await canvas!.evaluate((el) => el.isConnected)).toBe(true)
  }
  await button(page, 'Pause').tap()
  await page.getByLabel('Graphics quality').selectOption('automatic')
  await expect(page.locator('canvas')).toHaveAttribute('data-profile', 'balanced')
  await button(page, 'Return to menu').tap()
  await expect(button(page, 'Solo Race')).toBeVisible({ timeout: 20000 })
  expect(await canvas!.evaluate((el) => el.isConnected)).toBe(false)
})
test('fullscreen denial and absent orientation APIs allow continuing in the viewport', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: true })
    Element.prototype.requestFullscreen = () => Promise.reject(new Error('Denied'))
    Object.defineProperty(screen, 'orientation', { value: undefined })
  })
  await page.goto('./')
  await page.getByRole('button', { name: /fullscreen/i }).tap()
  await expect(page.getByText(/Fullscreen is unavailable/i)).toBeVisible()
  await button(page, 'Test Drive').tap()
  await expect(button(page, 'Pause')).toBeVisible({ timeout: 25000 })
})
