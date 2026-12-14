import { test, expect, type Page } from '@playwright/test'

// Collect uncaught page errors so every test can assert the app didn't crash.
function trackErrors (page: Page) {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  return errors
}

async function openHome (page: Page) {
  await page.goto('/')
  await expect(page.locator('.film-card').first()).toBeVisible({ timeout: 20_000 })
}

/** Waits until the service worker controls the page, like an installed app's second launch. */
async function waitForServiceWorker (page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready)
  if (!(await page.evaluate(() => !!navigator.serviceWorker.controller))) await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
}

test('homepage shows the programme without page errors', async ({ page }) => {
  const errors = trackErrors(page)
  await openHome(page)
  await expect(page.locator('.film-card .start-date').first()).toBeVisible()
  expect(errors).toEqual([])
})

test('layout fits the screen (no horizontal scroll)', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile layout only')
  await openHome(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})

test('tap a film, see its page, go back to the list', async ({ page }) => {
  const errors = trackErrors(page)
  await openHome(page)
  const link = page.locator('a.film-card-link').first()
  const href = await link.getAttribute('href')
  await link.click()
  await expect(page).toHaveURL(new RegExp(`${href}$`))
  await expect(page.locator('.arr-main h1')).not.toBeEmpty({ timeout: 20_000 })
  await page.goBack()
  await expect(page.locator('.film-card').first()).toBeVisible()
  expect(errors).toEqual([])
})

test('burger menu opens the overlay and navigates to an info page', async ({ page }) => {
  await openHome(page)
  await page.locator('#navright .material-icons').click()
  const overlay = page.locator('#myNav')
  await expect(overlay).toHaveCSS('width', /^[1-9]/)
  await overlay.getByRole('link', { name: 'Om Svaneke Bio' }).click()
  await expect(page).toHaveURL(/\/pages\/omBio$/)
  await expect(page.locator('#content')).not.toBeEmpty()
})

test('menu item "Hent Svaneke Bio som app": how-to on a phone, not on a computer without an offer', async ({ page, isMobile }) => {
  const errors = trackErrors(page)
  await openHome(page)
  await page.locator('#navright .material-icons').click()
  // Headless browsers never offer installing (beforeinstallprompt). A phone gets the how-to; a
  // computer, where installing takes the browser's offer, gets no menu item at all.
  if (!isMobile) {
    await expect(page.locator('#myNav').getByRole('link', { name: 'Om Svaneke Bio' })).toBeVisible()
    await expect(page.locator('#install-app')).toHaveCount(0)
    return
  }
  await page.locator('#install-app').click()
  const help = page.getByRole('dialog', { name: 'Hent Svaneke Bio som app' })
  await expect(help).toBeVisible()
  await help.getByRole('button', { name: 'OK' }).click()
  await expect(help).toBeHidden()
  expect(errors).toEqual([])
})

test('a ?install link opens the install help at once on a phone, and drops ?install from the address', async ({ page, isMobile }) => {
  const errors = trackErrors(page)
  await page.goto('/?install')
  await expect(page).not.toHaveURL(/install/, { timeout: 20_000 })
  const help = page.getByRole('dialog', { name: 'Hent Svaneke Bio som app' })
  if (!isMobile) {
    await page.waitForTimeout(1000)
    await expect(help).toHaveCount(0)
    return
  }
  await expect(help).toBeVisible()
  await help.getByRole('button', { name: 'OK' }).click()
  await expect(help).toBeHidden()
  expect(errors).toEqual([])
})

test.describe('installed app (PWA)', () => {
  test('manifest is valid and its icons load', async ({ page, request }) => {
    await page.goto('/')
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    expect(href).toBeTruthy()
    const res = await request.get(href!)
    expect(res.ok()).toBe(true)
    const manifest = await res.json()
    expect(manifest.start_url).toBe('/')
    expect(manifest.display).toBe('standalone')
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes)
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']))
    for (const icon of manifest.icons) {
      const iconRes = await request.get(icon.src)
      expect(iconRes.ok(), icon.src).toBe(true)
      expect(iconRes.headers()['content-type']).toContain('image/png')
    }
  })

  test('Chrome considers the app installable', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CDP installability check is Chromium-only')
    await page.goto('/')
    await waitForServiceWorker(page)
    const cdp = await page.context().newCDPSession(page)
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
    expect(installabilityErrors).toEqual([])
  })

  test('relaunch is served via the service worker and shows the programme', async ({ page }) => {
    const errors = trackErrors(page)
    await openHome(page)
    await waitForServiceWorker(page)
    await openHome(page)
    expect(errors).toEqual([])
  })

  test('relaunch without network shows the last programme', async ({ page, context }) => {
    await openHome(page)
    await waitForServiceWorker(page)
    await openHome(page) // fills the SW caches (shell, JS, /filmakt) under its control
    await context.setOffline(true)
    try {
      await openHome(page)
      await expect(page.locator('.film-card .start-date').first()).toBeVisible()
    } finally {
      await context.setOffline(false)
    }
  })

  test('resuming after 06:30 the next day refetches the programme', async ({ page }) => {
    // An installed app is resumed from the background rather than reloaded, so only the
    // visibility/focus handlers can pick up the new day's programme.
    await page.clock.install({ time: new Date('2026-12-01T22:00:00') })
    await openHome(page)

    let refetched = false
    page.on('request', r => { if (/\/filmakt(\?|$)/.test(r.url())) refetched = true })
    await page.clock.fastForward('09:00:00') // -> 07:00 the next morning
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect.poll(() => refetched, { timeout: 15_000 }).toBe(true)
    await expect(page.locator('.film-card').first()).toBeVisible()
  })

  test('each build ships its own service worker (build id stamped into sw.js)', async ({ request }) => {
    const { id } = await (await request.get('/_nuxt/builds/latest.json')).json()
    const sw = await (await request.get('/sw.js')).text()
    expect(sw).not.toContain('__BUILD_ID__')
    expect(sw).toContain(`const BUILD_ID = '${id}'`)
  })
})
