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
  // Urutan acak dibuat tetap kronologis supaya postingan pertama selalu A.
  await page.addInitScript(() => {
    // Tetap unik, karena React Router memakainya untuk kunci halaman.
    let n = 0
    Math.random = () => 0.999 + ++n / 1e9
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Coba demo' }).tap()
  await expect(page.locator('[data-post=A]')).toBeVisible()
  await swipe(330, 320, -260, 4)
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
  const copy = page.locator('.panel.on .copy')
  const opening = await copy.innerText()
  await page.waitForTimeout(450)
  for (let i = 0; i < 30; i++) {
    await swipe(185, i % 2 ? 210 : 490, 0, i % 2 ? 250 : -250)
    if (i % 2) await expect(copy).toHaveText(opening, { useInnerText: true })
    else await expect(copy).not.toHaveText(opening, { useInnerText: true })
    await expect(page.locator('video')).toHaveCount(1)
  }
  // Geser kiri dan kanan memindah menu, dan urutan video dibuka dengan klip lain.
  await swipe(320, 400, -240, 0)
  await expect(page).toHaveURL(/koleksi/)
  await page.waitForTimeout(450)
  await swipe(60, 600, 240, 0)
  await expect(page).toHaveURL(/video/)
  await expect(copy).not.toHaveText(opening, { useInnerText: true })
  await page.waitForTimeout(450)
  await swipe(60, 400, 240, 0)
  await expect(page).toHaveURL(/jelajah/)
  await page.waitForTimeout(450)
  await swipe(60, 600, 240, 0)
  await expect(page).toHaveURL(/4173\/$/)
  await expect(page.locator('[data-post=A]')).toBeVisible()
  await page.waitForTimeout(450)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('link', { name: 'Video', exact: true }).click()
  await expect(page.locator('.viewer .playBadge')).toBeVisible()
  await expect(page.locator('video')).toHaveCount(0)
})
test('F09 · tarik untuk mengacak, cubit dan ketuk dua kali', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Injeksi sentuhan menggunakan CDP Chromium.')
  const cdp = await context.newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: number[][]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
  await page.goto('/')
  await page.getByRole('button', { name: 'Coba demo' }).tap()
  await page.locator('article').first().waitFor()
  const order = () =>
    page.locator('article').evaluateAll((a) => a.map((x) => (x as HTMLElement).dataset.post).join())
  const seen = new Set([await order()])
  // Dimulai di atas media, tempat jari paling sering berada.
  for (let k = 0; k < 4; k++) {
    await touch('touchStart', [[190, 300]])
    for (let i = 1; i <= 10; i++) {
      await touch('touchMove', [[190, 300 + i * 24]])
      await page.waitForTimeout(12)
    }
    await touch('touchEnd', [])
    await page.waitForTimeout(400)
    seen.add(await order())
  }
  expect(seen.size).toBeGreaterThan(1)
  const photo = page.locator('article:not(:has(.playBadge)) .mediaBtn').first()
  await photo.scrollIntoViewIfNeeded()
  await photo.tap()
  const zoom = page.locator('.lightbox .slide:not([inert]) .zoom')
  await zoom.waitFor()
  await page.waitForTimeout(400)
  await touch('touchStart', [
    [170, 420],
    [220, 420],
  ])
  for (let i = 1; i <= 8; i++)
    await touch('touchMove', [
      [170 - i * 10, 420],
      [220 + i * 10, 420],
    ])
  await touch('touchEnd', [])
  await expect(zoom).toHaveAttribute('style', /scale\([2-5]/)
  await page.waitForTimeout(400)
  for (let i = 0; i < 2; i++) {
    await touch('touchStart', [[190, 420]])
    await touch('touchEnd', [])
    await page.waitForTimeout(70)
  }
  await expect(zoom).not.toHaveAttribute('style', /scale/)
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
