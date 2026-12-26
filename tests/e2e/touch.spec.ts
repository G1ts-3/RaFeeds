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
  // Geser antar foto di layar penuh.
  await page.locator('[data-post=A] .mediaBtn').first().tap()
  const box = page.getByRole('dialog', { name: 'Media layar penuh' })
  await expect(box).toContainText('1/4')
  await page.waitForTimeout(300)
  await swipe(330, 420, -260, 4)
  await expect(box).toContainText('2/4')
  await page.goBack()
  await expect(box).toHaveCount(0)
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
test('F10 · tahan dengan jari, guliran tidak memicu pratinjau', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Injeksi sentuhan menggunakan CDP Chromium.')
  const cdp = await context.newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  await page.goto('/')
  await page.getByRole('button', { name: 'Coba demo' }).tap()
  await page.getByRole('link', { name: 'Jelajah', exact: true }).tap()
  await page.locator('[data-tile=A]').waitFor()
  await page.waitForTimeout(500)
  await page.locator('[data-tile=A]').scrollIntoViewIfNeeded()
  const r = (await page.locator('[data-tile=A]').boundingBox())!,
    x = r.x + r.width / 2,
    y = r.y + r.height / 2
  const box = page.getByRole('dialog', { name: 'Pratinjau postingan' })
  await touch('touchStart', x, y)
  for (let i = 1; i <= 5; i++) await touch('touchMove', x, y - i * 12)
  await page.waitForTimeout(600)
  await expect(box).toHaveCount(0)
  for (let i = 5; i >= 0; i--) await touch('touchMove', x, y - i * 12)
  await touch('touchEnd')
  await page.waitForTimeout(300)
  await expect(page).toHaveURL(/jelajah$/)
  await touch('touchStart', x, y)
  await expect(box).toBeVisible()
  const top = await page.evaluate(() => scrollY)
  // Geseran saat jari masih menahan tidak memindah menu atau menggulir halaman.
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', x - i * 12, y - i * 10)
    await page.waitForTimeout(16)
  }
  await touch('touchEnd')
  await page.waitForTimeout(400)
  await expect(box).toBeVisible()
  await expect(page).toHaveURL(/jelajah$/)
  expect(await page.evaluate(() => scrollY)).toBe(top)
  await box.getByRole('button', { name: 'Favorit' }).tap()
  await expect(box).toHaveCount(0)
  await expect(page).toHaveURL(/jelajah$/)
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
test('F11 · bilah menu tetap terpasang dan lensa tidak mundur', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Memakai sentuhan Chromium.')
  await page.goto('/')
  await page.getByRole('button', { name: 'Coba demo' }).tap()
  await page.locator('article').first().waitFor()
  await page.evaluate(() => document.querySelector('nav')!.setAttribute('data-asli', ''))
  let from = 0
  for (const [name, to] of [
    ['Koleksi', 3],
    ['Jelajah', 1],
    ['Video', 2],
    ['Beranda', 0],
  ] as const) {
    const track = page.evaluate(
      () =>
        new Promise<number[]>((done) => {
          const all: number[] = [],
            begin = performance.now()
          const step = () => {
            const nav = document.querySelector('nav')!.getBoundingClientRect(),
              lens = document.querySelector('.lens')!.getBoundingClientRect()
            all.push((lens.x + lens.width / 2 - nav.x - 6) / ((nav.width - 12) / 4) - 0.5)
            if (performance.now() - begin < 1100) requestAnimationFrame(step)
            else done(all)
          }
          step()
        }),
    )
    await page.getByRole('link', { name, exact: true }).tap()
    const seen = await track,
      way = Math.sign(to - from)
    expect(seen.at(-1)).toBeCloseTo(to, 1)
    // Setiap frame bergerak ke arah tujuan.
    seen.forEach((v, i) => i && expect((v - seen[i - 1]) * way).toBeGreaterThan(-0.05))
    from = to
  }
  await expect(page.locator('nav[data-asli]')).toHaveCount(1)
})
test('F12 · header dan bilah menu menutup saat digulir', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Injeksi sentuhan menggunakan CDP Chromium.')
  const cdp = await context.newCDPSession(page)
  const drag = async (dy: number) => {
    const y = dy < 0 ? 600 : 250
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 30, y }] })
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: 30, y: y + (dy * i) / 12 }],
      })
      await page.waitForTimeout(16)
    }
    await page.waitForTimeout(120)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  // Lebar kaca yang terlihat dan letak header di setiap frame.
  const record = () =>
    page.evaluate(
      () =>
        new Promise<number[][]>((done) => {
          const all: number[][] = [],
            begin = performance.now()
          const step = () => {
            const nav = document.querySelector('nav')!.getBoundingClientRect()
            all.push([
              document.querySelector('.glass')!.getBoundingClientRect().right - nav.left,
              document.querySelector('.bar')!.getBoundingClientRect().bottom,
            ])
            if (performance.now() - begin < 1300) requestAnimationFrame(step)
            else done(all)
          }
          step()
        }),
    )
  const oneWay = (list: number[][], way: number) =>
    list.forEach((v, i) => i && v.forEach((n, k) => expect((n - list[i - 1][k]) * way).toBeGreaterThan(-1)))
  await page.goto('/')
  await page.getByRole('button', { name: 'Coba demo' }).tap()
  await page.locator('article').first().waitFor()
  await page.waitForTimeout(400)
  const nav = page.locator('nav'),
    full = (await nav.boundingBox())!.width
  let track = record()
  await drag(-350)
  let seen = await track
  oneWay(seen, -1)
  expect(seen.at(-1)![0]).toBeCloseTo(64, 0)
  expect(seen.at(-1)![1]).toBeLessThanOrEqual(0)
  const icon = (await page.locator('nav [data-pin] svg').boundingBox())!,
    box = (await nav.boundingBox())!
  expect(Math.abs(icon.x + icon.width / 2 - box.x - 32)).toBeLessThan(1.5)
  expect(Math.abs(icon.y + icon.height / 2 - box.y - 32)).toBeLessThan(2.5)
  track = record()
  await drag(120)
  seen = await track
  oneWay(seen, 1)
  expect(seen.at(-1)![0]).toBeCloseTo(full, 0)
  expect(seen.at(-1)![1]).toBeGreaterThan(50)
  // Ikon yang tersisa membuka bilah lagi tanpa memindah halaman atau menggulir.
  await drag(-300)
  await expect(nav).toHaveClass(/mini/)
  await page.waitForTimeout(450)
  const y = await page.evaluate(() => scrollY)
  await page.locator('nav [data-pin]').tap()
  await expect(nav).not.toHaveClass(/mini/)
  await page.waitForTimeout(450)
  expect(await page.evaluate(() => scrollY)).toBe(y)
  await drag(-200)
  await expect(nav).toHaveClass(/mini/)
  await page.locator('nav [data-pin]').tap()
  await page.waitForTimeout(450)
  await page.getByRole('link', { name: 'Jelajah', exact: true }).tap()
  await expect(page).toHaveURL(/jelajah$/)
  await expect(nav).not.toHaveClass(/mini/)
})
