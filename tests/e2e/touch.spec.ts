import { test, expect } from '@playwright/test'
test.use({ isMobile: true })
test('F02 V01 V04 · sentuhan, tahan, gerakan dikurangi', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Injeksi sentuhan menggunakan CDP Chromium.')
  const cdp = await context.newCDPSession(page)
  async function swipe(x: number, y: number, dx: number, dy: number) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    for (let i = 1; i <= 6; i++) {
      if (dx) await page.waitForTimeout(44)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }],
      })
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await page.goto('/')
  await page.getByRole('button', { name: 'Coba demo' }).tap()
  await expect(page.locator('[data-post=A]')).toBeVisible()
  await swipe(300, 320, -200, 4)
  await expect(page.locator('[data-post=A] .badge')).toHaveText('2/4')
  await page.waitForTimeout(500)
  const avatar = await page.locator('.stories a').first().boundingBox()
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: avatar!.x + 20, y: avatar!.y + 20 }],
  })
  await page.waitForTimeout(60)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(page.locator('.segments i span')).toBeVisible()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 390 }] })
  await page.waitForTimeout(120)
  const progress = () => page.locator('.segments i span').getAttribute('style')
  const before = await progress()
  await page.waitForTimeout(420)
  expect(await progress()).toBe(before)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.getByRole('button', { name: 'Tutup' }).tap()
  await page.getByRole('link', { name: 'Video', exact: true }).tap()
  await expect(page.locator('.copy')).toContainText('Lampu mulai menyala.')
  for (let i = 0; i < 30; i++) {
    await swipe(185, i % 2 ? 210 : 490, 0, i % 2 ? 250 : -250)
    await expect(page.locator('.copy')).toContainText(i % 2 ? 'Lampu mulai menyala.' : 'Menjelang malam.')
    await expect(page.locator('video')).toHaveCount(1)
  }
  await page.getByRole('button', { name: 'Kembali' }).click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('link', { name: 'Video', exact: true }).click()
  await expect(page.locator('.viewer .playBadge')).toBeVisible()
  await expect(page.locator('video')).toHaveCount(0)
})
test('F08 S03 · privasi, skala teks dan penyimpanan', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Privasi dan data' }).click()
  await expect(page.locator('h1')).toHaveText('Privasi dan data')
  await page.getByRole('button', { name: 'Kembali' }).click()
  await page.getByRole('button', { name: 'Sambungkan Drive' }).click()
  await expect(page.locator('dialog')).toContainText('belum diaktifkan')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Coba demo' }).click()
  await page.locator('[data-post=B]').waitFor()
  await page.addStyleTag({ content: 'html{font-size:200%}' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  expect(
    await page.evaluate(async () => {
      const keys = await caches.keys()
      const requests = (await Promise.all(keys.map(async (k) => (await caches.open(k)).keys()))).flat()
      return requests.filter(
        (r) =>
          new URL(r.url).origin !== location.origin ||
          r.url.endsWith('.mp4') ||
          r.headers.has('Authorization'),
      ).length
    }),
  ).toBe(0)
})
