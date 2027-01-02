import { readFile } from 'node:fs/promises'
import { test, expect, type Download, type Page } from '@playwright/test'
async function videoSupport(p: Page) {
  return p.evaluate(async () => {
    const v = document.createElement('video')
    v.muted = true
    v.src = '/demo/demo_tt_1.mp4'
    try {
      await v.play()
      v.pause()
      return true
    } catch {
      return false
    }
  })
}
const demo = async (p: Page) => {
  // Urutan acak dibuat tetap kronologis supaya postingan pertama selalu A.
  await p.addInitScript(() => {
    // Tetap unik, karena React Router memakainya untuk kunci halaman.
    let n = 0
    Math.random = () => 0.999 + ++n / 1e9
  })
  await p.goto('/')
  await p.getByRole('button', { name: 'Coba demo' }).click()
  await expect(p.locator('[data-post=A]')).toBeVisible()
}
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).first()
const tab = (p: Page, name: string) =>
  p.getByRole('navigation').getByRole('link', { name, exact: true }).click()
const position = (p: Page) => p.evaluate(() => scrollY)
test('F01 F02 F05 · album, kembali, simpan dan favorit', async ({ page: p }) => {
  const external: string[] = []
  p.on('request', (r) => {
    if (!r.url().startsWith('http://localhost:4173')) external.push(new URL(r.url()).hostname)
  })
  await demo(p)
  const first = p.locator('[data-post=A]')
  await expect(p.locator('article')).toHaveCount(6)
  // Empat foto tampil sekaligus sebagai grid, dan foto yang diketuk langsung terbuka.
  await expect(first.locator('.cell')).toHaveCount(4)
  await first.getByRole('button', { name: 'Perbesar foto 3 dari 4' }).click()
  await expect(p.getByRole('dialog', { name: 'Media layar penuh' })).toContainText('3/4')
  await p.goBack()
  await first.getByRole('button', { name: 'Simpan' }).click()
  await p.locator('[data-post=B]').getByRole('button', { name: 'Favorit' }).click()
  await p.evaluate(() => scrollTo(0, 77))
  const y = await position(p)
  await first.locator('.author').click()
  await expect(p.getByText('3 arsip · 1 kanal')).toBeVisible()
  await button(p, 'Kembali').click()
  await expect(first.locator('.cell')).toHaveCount(4)
  await expect.poll(() => position(p)).toBe(y)
  await p.reload()
  await expect(first.getByRole('button', { name: 'Simpan' })).toHaveAttribute('aria-pressed', 'true')
  await tab(p, 'Koleksi')
  await expect(p.locator('.tile:visible')).toHaveCount(1)
  await expect(p.locator('.tile:visible')).toHaveAttribute('href', '/lihat/B')
  await button(p, 'Tersimpan').click()
  await expect(p.locator('.tile:visible')).toHaveAttribute('href', '/lihat/A')
  await p.locator('.tile:visible').click()
  const on = p.locator('main[data-at=on] .panel.on')
  await expect(on.locator('.count')).toHaveText('3/4')
  await on.getByRole('button', { name: 'Simpan' }).click()
  await p.keyboard.press('Escape')
  await expect(p.getByText(/Ketuk ikon simpan/)).toBeVisible()
  expect(external).toEqual([])
})
test('F03 F04 F06 · Story, profil, tautkan dan pisahkan, cari', async ({ page: p }) => {
  await demo(p)
  await p.getByRole('link', { name: 'Story Nara Kota 11 Des' }).click()
  await expect(p.locator('.viewerTop')).toContainText('11 Des')
  await button(p, 'Jeda').first().click()
  await expect(button(p, 'Putar')).toBeVisible()
  await button(p, 'Tutup').click()
  await p.locator('[data-post=A] .author').click()
  await button(p, 'Hubungkan kanal').click()
  await p.locator('dialog select').selectOption('c2')
  await button(p, 'Konfirmasi penggabungan').click()
  await expect(p.getByText('4 arsip · 2 kanal')).toBeVisible()
  await expect(p.locator('.tile:visible')).toHaveCount(4)
  await button(p, 'Pisahkan kanal').click()
  await p.locator('dialog select').selectOption('c2')
  await button(p, 'Konfirmasi pemisahan').click()
  await expect(p.locator('.tile:visible')).toHaveCount(3)
  await tab(p, 'Jelajah')
  const q = p.getByRole('searchbox')
  await q.fill('NARA_KOTA')
  await expect(p.locator('.tile:visible')).toHaveCount(1)
  await q.fill('hujan')
  await expect(p.locator('.tile:visible')).toHaveAttribute('href', '/lihat/A')
  await q.fill('zzz')
  await expect(p.getByText('Belum ada yang cocok.')).toBeVisible()
  await button(p, 'Reset filter').first().click()
  await expect(p.locator('.tile:visible')).toHaveCount(8)
})
test('F07 · live, seek, lanjut, riwayat', async ({ page: p }) => {
  await demo(p)
  test.skip(
    p.context().browser()?.browserType().name() === 'webkit' && !(await videoSupport(p)),
    'Browser pengujian menolak MP4 lokal, periksa V03.',
  )
  await p.locator('[data-post=G] .mediaBtn').click()
  const v = p.locator('video')
  await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.duration)).toBe(48)
  await v.evaluate((el: HTMLVideoElement) => {
    el.pause()
    el.currentTime = 12
  })
  await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeCloseTo(12, 0)
  await p.locator('main[data-at=on] .panel.on').getByRole('button', { name: 'Kembali' }).click()
  await tab(p, 'Koleksi')
  await p.locator('main[data-at=on] .continue a').first().click()
  await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThanOrEqual(12)
  await button(p, 'Kembali').click()
  await button(p, 'Riwayat').click()
  await button(p, 'Hapus riwayat perangkat ini').click()
  await button(p, 'Batal').click()
  await expect(p.locator('.tile:visible').first()).toBeVisible()
  await button(p, 'Hapus riwayat perangkat ini').click()
  await button(p, 'Hapus riwayat').click()
  await expect(p.locator('.tile:visible')).toHaveCount(0)
})
test('F08 V01 V04 · video, keyboard, hemat data, tema', async ({ page: p }) => {
  await demo(p)
  test.skip(
    p.context().browser()?.browserType().name() === 'webkit' && !(await videoSupport(p)),
    'Browser pengujian menolak MP4 lokal, periksa V03.',
  )
  await tab(p, 'Video')
  await expect(p.locator('video')).toHaveCount(1)
  await expect
    .poll(() => p.locator('video').evaluate((el: HTMLVideoElement) => el.currentTime))
    .toBeGreaterThan(0)
  // Urutan diacak, jadi pembandingnya adalah klip pertama yang tampil.
  const copy = p.locator('main[data-at=on] .panel.on .copy')
  const opening = await copy.innerText()
  for (let i = 0; i < 30; i++) {
    await p.keyboard.press(i % 2 ? 'ArrowUp' : 'ArrowDown')
    if (i % 2) await expect(copy).toHaveText(opening, { useInnerText: true })
    else await expect(copy).not.toHaveText(opening, { useInnerText: true })
    await expect(p.locator('video')).toHaveCount(1)
  }
  await p.keyboard.press('Escape')
  await p.getByRole('link', { name: 'Pengaturan akun' }).click()
  await button(p, 'Gelap').click()
  await p.getByLabel('Hemat data').check()
  await expect(p.getByText('Tersimpan di perangkat ini')).toBeVisible()
  await p.reload()
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'Gelap')
  await tab(p, 'Video')
  await expect(p.locator('.viewer .playBadge')).toBeVisible()
  await expect(p.locator('video')).toHaveCount(0)
  await p.locator('.viewer .playBadge').click()
  await expect(p.locator('video')).toHaveCount(1)
  await button(p, 'Kembali').click()
  await expect(p.locator('video')).toHaveCount(0)
})
test('V03 - kegagalan media dan navigasi kembali', async ({ page: p }) => {
  await demo(p)
  await p.route('**/demo/*.mp4', (r) => r.fulfill({ status: 200, contentType: 'video/mp4', body: 'invalid' }))
  await tab(p, 'Video')
  await expect(p.getByText('Format ini belum bisa diputar di perangkatmu.')).toBeVisible()
  await button(p, 'Kembali').click()
  await expect(p.locator('[data-post=A]')).toBeVisible()
})
test('P02 · offline dan keluar', async ({ page: p, context }) => {
  await demo(p)
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await p.locator('[data-post=A] .author').click()
  await expect(p.locator('.tile:visible')).toHaveCount(3)
  await context.setOffline(true)
  await p.reload()
  await expect(p.locator('.status')).toContainText('offline')
  await expect(p.locator('.tile:visible')).toHaveCount(3)
  await context.setOffline(false)
  await p.goto('/')
  await button(p, 'Keluar demo').click()
  await expect(button(p, 'Coba demo')).toBeVisible()
  await p.goto('/post/A')
  await expect(button(p, 'Coba demo')).toBeVisible()
})
test('P03 · enam ukuran, dua tema, tanpa overflow', async ({ page: p }, info) => {
  await demo(p)
  for (const [width, height] of [
    [320, 680],
    [360, 800],
    [390, 844],
    [768, 1024],
    [1440, 900],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height })
    await p.emulateMedia({ colorScheme: width === 360 || width === 768 ? 'dark' : 'light' })
    await p.waitForTimeout(120)
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await p.screenshot({ path: info.outputPath('feed-' + width + '.png') })
    await expect(p.locator('[data-post=A] .picture img').first()).toBeInViewport()
  }
})
test('F09 · ketuk memperbesar, video fokus berputar, acak, urut, foto profil', async ({ page: p }) => {
  await demo(p)
  const y = await position(p)
  await p.locator('[data-post=A] .mediaBtn').first().click()
  const box = p.getByRole('dialog', { name: 'Media layar penuh' })
  await expect(box).toContainText('1/4')
  await p.keyboard.press('ArrowRight')
  await expect(box).toContainText('2/4')
  await p.goBack()
  await expect(box).toHaveCount(0)
  expect(await position(p)).toBe(y)
  // Ketukan pada caption membuka postingannya, di slide yang terakhir dilihat.
  await p.locator('[data-post=A] .caption').click()
  await expect(p).toHaveURL(/post\/A$/)
  await expect(p.getByRole('dialog', { name: 'Postingan' })).toContainText('2/4')
  await p.goBack()
  await expect(p).toHaveURL(/4173\/$/)
  if (await videoSupport(p)) {
    const clip = p.locator('[data-post=C]')
    const total = await clip.locator('.badge').innerText()
    const card = p.locator('article:has(.playBadge)').first()
    await card.locator('.frame').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await expect(p.locator('video.inline')).toHaveCount(1)
    await expect
      .poll(() => p.locator('video.inline').evaluate((v: HTMLVideoElement) => (v.muted ? v.currentTime : 0)))
      .toBeGreaterThan(0)
    await clip.locator('.frame').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await expect
      .poll(() => clip.locator('video.inline').evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(1.1)
    await expect(clip.locator('.badge')).not.toHaveText(total)
    await p.evaluate(() => scrollTo(0, 0))
    await expect(clip.locator('.badge')).toHaveText(total)
  }
  await tab(p, 'Jelajah')
  const list = () => p.locator('.tile:visible').evaluateAll((t) => t.map((a) => a.getAttribute('href')))
  await button(p, 'Terbaru').click()
  await expect(button(p, 'Terbaru')).toHaveAttribute('aria-pressed', 'true')
  await p.waitForTimeout(300)
  const newest = await list()
  await button(p, 'Terlama').click()
  await expect.poll(async () => (await list())[0]).not.toBe(newest[0])
  await button(p, 'Acak').click()
  await p.evaluate(() => {
    let n = 7
    Math.random = () => (n = (n * 16807) % 2147483647) / 2147483647
  })
  await p.waitForTimeout(300)
  const before = await list()
  await button(p, 'Muat ulang').click()
  await expect.poll(async () => (await list()).join()).not.toBe(before.join())
  await tab(p, 'Beranda')
  await p.locator('[data-post=A] .author').click()
  await button(p, 'Ganti foto profil').click()
  await p.locator('input[type=file]').setInputFiles('public/demo/demo_ig_1.webp')
  const face = p.locator('.face img')
  await expect(face).toHaveAttribute('src', /^data:image/)
  const size = await face.boundingBox()
  expect(size!.width).toBe(size!.height)
})
test('F10 · tahan postingan di Jelajah dan profil membuka pratinjau', async ({ page: p }) => {
  await demo(p)
  await tab(p, 'Jelajah')
  const box = p.getByRole('dialog', { name: 'Pratinjau postingan' })
  const hold = async (id: string) => {
    // Kotak diukur setelah halaman berhenti bergeser.
    await p.locator('main[data-at=on] [data-tile=' + id + ']').waitFor()
    await p.waitForTimeout(450)
    const r = (await p.locator('main[data-at=on] [data-tile=' + id + ']').boundingBox())!
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
    await p.mouse.down()
    await expect(box).toBeVisible()
    await p.mouse.up()
  }
  await hold('A')
  await p.waitForTimeout(200)
  await expect(box).toContainText('Kereta terakhir sebelum hujan.')
  await expect(box).toContainText('1/4')
  await expect(p).toHaveURL(/jelajah$/)
  await box.getByRole('button', { name: 'Simpan' }).click()
  await expect(box).toHaveCount(0)
  await hold('A')
  await expect(box.getByRole('button', { name: 'Hapus dari tersimpan' })).toBeVisible()
  await p.goBack()
  await expect(box).toHaveCount(0)
  await expect(p).toHaveURL(/jelajah$/)
  await hold('A')
  await p.mouse.click(8, 8)
  await expect(box).toHaveCount(0)
  if (await videoSupport(p)) {
    await hold('C')
    await expect
      .poll(() => box.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeGreaterThan(1.05)
    await expect(box.locator('.badge')).toHaveText(/^00:0[0-7]$/)
    await p.keyboard.press('Escape')
    await expect(p.locator('video')).toHaveCount(0)
  }
  // Ketukan di Jelajah langsung membuka pemutar gulir. Tautan profilnya membuka profil, bukan kembali.
  await p.locator('main[data-at=on] [data-tile=A]').click()
  await expect(p).toHaveURL(/lihat\/A$/)
  const on = p.locator('main[data-at=on] .panel.on')
  await expect(on.locator('h2')).toHaveText('Jelajah')
  await expect(on.getByRole('button', { name: 'Perbesar foto' })).toBeVisible()
  await on.locator('.copy a').click()
  await expect(p).toHaveURL(/kreator/)
  await p.goBack()
  await p.goBack()
  await expect(p).toHaveURL(/jelajah$/)
  await hold('A')
  await box.getByRole('button', { name: 'Lihat profil' }).click()
  await expect(p).toHaveURL(/kreator/)
  await expect(p.getByText('3 arsip · 1 kanal')).toBeVisible()
  await hold('A')
  await box.getByRole('button', { name: 'Buka', exact: true }).click()
  await expect(p).toHaveURL(/lihat\/A$/)
  await p.goBack()
  await p.locator('main[data-at=on] [data-tile=A]').click()
  await expect(p).toHaveURL(/lihat\/A$/)
})
test('F18 · unduh satu media, isi album dan video', async ({ page: p, browserName }) => {
  await p.setViewportSize({ width: 360, height: 640 })
  await demo(p)
  const playable = browserName !== 'webkit' || (await videoSupport(p))
  const original = async (download: Download, pattern: RegExp) => {
    const name = download.suggestedFilename()
    expect(name).toMatch(pattern)
    const source = await readFile('public/demo/' + name)
    expect((await readFile(await download.path())).equals(source)).toBe(true)
  }
  const roomy = async (area: string) => {
    const list = await p
      .locator(area)
      .last()
      .locator('.icon')
      .evaluateAll((all) => all.map((e) => e.getBoundingClientRect().toJSON() as DOMRect))
    expect(list).toHaveLength(playable ? 4 : 3)
    list.forEach((r, i) => {
      expect(r.width).toBeGreaterThanOrEqual(44)
      expect(r.left).toBeGreaterThanOrEqual(0)
      expect(r.right).toBeLessThanOrEqual(360)
      expect(r.top).toBeGreaterThanOrEqual(0)
      expect(r.bottom).toBeLessThanOrEqual(640)
      for (const o of list.slice(i + 1))
        expect(r.right <= o.left + 1 || r.bottom <= o.top + 1 || o.bottom <= r.top + 1).toBe(true)
    })
  }
  const album = p.locator('[data-post=A]')
  // Dari grid, pilih satu slide tanpa harus membuka layar penuh.
  await album.getByRole('button', { name: 'Unduh' }).click()
  const sheet = p.getByRole('dialog', { name: 'Unduh ke perangkat' })
  const one = sheet.getByRole('button', { name: 'Slide ini' })
  const picker = sheet.getByRole('button', { name: /Slide \d+ dari 4/ })
  await expect(sheet.getByRole('button', { name: 'Semua slide' })).toBeVisible()
  await expect(sheet.locator('img')).toHaveCount(0)
  await expect(picker).toHaveAttribute('aria-expanded', 'false')
  const bounds = (await sheet.boundingBox())!
  expect(Math.abs(bounds.y + bounds.height / 2 - 320)).toBeLessThan(2)
  expect(bounds.x).toBeGreaterThan(16)
  await picker.click()
  await sheet.getByRole('button', { name: 'Pilih slide 4' }).click()
  await expect(picker).toContainText('Slide 4 dari 4')
  await expect(picker).toHaveAttribute('aria-expanded', 'false')
  await p.screenshot({ path: '.tmp/unduh-album.png' })
  let file = p.waitForEvent('download')
  await one.click()
  await original(await file, /^demo_ig_4\.webp$/)
  await expect(sheet).toHaveCount(0)
  await album.getByRole('button', { name: 'Perbesar foto 3 dari 4' }).click()
  const viewer = p.getByRole('dialog', { name: 'Media layar penuh' })
  await expect(viewer).toContainText('3/4')
  await p.waitForTimeout(500)
  await p.screenshot({ path: '.tmp/unduh-foto.png' })
  await viewer.getByRole('button', { name: 'Unduh' }).click()
  await expect(picker).toContainText('Slide 3 dari 4')
  await p.goBack()
  await expect(sheet).toHaveCount(0)
  await expect(viewer).toContainText('3/4')
  await viewer.getByRole('button', { name: 'Unduh' }).click()
  file = p.waitForEvent('download')
  await one.click()
  await original(await file, /^demo_ig_3\.webp$/)
  await expect(p.getByText('Unduhan dimulai.')).toBeVisible()
  await expect(viewer).toContainText('3/4')
  await p.goBack()
  await tab(p, 'Video')
  await expect(p.locator('.panel.on .copy b')).toBeVisible()
  // Saat WebKit menolak MP4, hanya tombol suara yang hilang. Unduhan tetap harus utuh.
  if (!playable) await expect(p.getByText('Format ini belum bisa diputar di perangkatmu.')).toBeVisible()
  else
    await expect(
      p.locator('.panel.on .sideActions').getByRole('button', { name: /suara|Bisukan/ }),
    ).toBeVisible()
  await p.waitForTimeout(500)
  await roomy('.panel.on .sideActions')
  await p.screenshot({ path: '.tmp/unduh-video.png' })
  file = p.waitForEvent('download')
  await p.locator('.panel.on').getByRole('button', { name: 'Unduh' }).click()
  await original(await file, /^demo_\w+\.mp4$/)
})

test('F18 · pratinjau album menunggu pilihan dan mengunduh setiap file tepat sekali', async ({ page: p }) => {
  await demo(p)
  await tab(p, 'Jelajah')
  const tile = p.locator('main[data-at=on] [data-tile=A]')
  const peek = p.getByRole('dialog', { name: 'Pratinjau postingan' })
  const sheet = p.getByRole('dialog', { name: 'Unduh ke perangkat' })
  const downloads: Download[] = []
  p.on('download', (d) => downloads.push(d))
  await tile.hover()
  await p.mouse.down()
  await expect(peek).toBeVisible()
  await p.mouse.up()
  await peek.locator('.slides').evaluate((el) => {
    el.scrollLeft = el.clientWidth
  })
  await expect(peek).toContainText('2/4')
  const trigger = peek.getByRole('button', { name: 'Unduh' })
  await trigger.click()
  await expect(sheet.getByRole('button', { name: /Slide 2 dari 4/ })).toBeVisible()
  await sheet.getByRole('button', { name: 'Batal', exact: true }).click()
  await expect(sheet).toHaveCount(0)
  await expect(peek).toContainText('2/4')
  await trigger.click()
  await expect(sheet).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(peek).toContainText('2/4')
  expect(downloads).toHaveLength(0)
  await trigger.click()
  await sheet.getByRole('button', { name: 'Slide ini' }).click()
  await expect.poll(() => downloads.map((d) => d.suggestedFilename())).toEqual(['demo_ig_2.webp'])
  await trigger.click()
  await sheet.getByRole('button', { name: 'Semua slide' }).click()
  await expect(sheet).toHaveCount(0)
  await expect
    .poll(() =>
      downloads
        .slice(1)
        .map((d) => d.suggestedFilename())
        .sort(),
    )
    .toEqual([1, 2, 3, 4].map((n) => 'demo_ig_' + n + '.webp'))
  for (const download of downloads) {
    const original = await readFile('public/demo/' + download.suggestedFilename())
    expect((await readFile(await download.path())).equals(original)).toBe(true)
  }
  await p.goBack()
  await expect(peek).toHaveCount(0)
  await expect(p).toHaveURL(/jelajah$/)
})

test('Logo baru dan animasi pembuka hanya berjalan saat pertama buka', async ({ page: p }) => {
  await p.goto('/')
  const launch = p.locator('.launch')
  await expect(launch).toBeVisible()
  await expect(p.locator('video')).toHaveCount(0)
  await p.getByRole('button', { name: 'Coba demo' }).click()
  await expect(p.locator('[data-post=A]')).toBeVisible()
  await expect(launch).toHaveCount(0, { timeout: 3000 })
  await expect(p.locator('.homebar .brandWord')).toBeVisible()
  await expect(p.locator('.homebar .brandMark')).toBeHidden()
  await p.getByRole('button', { name: 'Keluar demo' }).click()
  await expect(launch).toHaveCount(0)
  await p.setViewportSize({ width: 768, height: 1024 })
  await expect(p.locator('.welcome .brandWord')).toBeVisible()
  await p.getByRole('button', { name: 'Coba demo' }).click()
  await expect(p.locator('.navBrand .brandMark')).toBeVisible()
  await expect(p.locator('.navBrand .brandWord')).toBeHidden()
  await p.setViewportSize({ width: 1280, height: 800 })
  await expect(p.locator('.navBrand .brandWord')).toBeVisible()
  await expect(p.locator('.navBrand .brandMark')).toBeHidden()
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.reload()
  await expect(launch).toHaveCount(0)
})

test('Filter Jelajah tidak meninggalkan tepi hijau saat lepas fokus', async ({ page: p, browserName }) => {
  await demo(p)
  await tab(p, 'Jelajah')
  await button(p, 'Filter').click()
  const dlg = p.getByRole('dialog', { name: 'Filter Jelajah' })
  await expect(dlg).toBeVisible()
  const from = dlg.getByLabel('Dari')
  const to = dlg.getByLabel('Sampai')
  const outlineStyle = (loc: ReturnType<typeof dlg.locator>) =>
    loc.evaluate((el) => getComputedStyle(el).outlineStyle)

  // Sentuhan pada tanggal maupun setelah pengisian tidak menampilkan ring fokus hijau menetap.
  await from.tap()
  expect(await outlineStyle(from)).toBe('none')
  await from.fill('2026-12-10')
  await expect.poll(() => from.evaluate((el) => el === document.activeElement)).toBe(false)
  expect(await outlineStyle(from)).toBe('none')

  // Mengetuk ruang non-kontrol (judul panel atau sela baris) langsung melepas fokus tanpa menutup dialog.
  await to.tap()
  expect(await outlineStyle(to)).toBe('none')
  if (browserName === 'chromium') {
    const rowBox = (await dlg.locator('.filterRow').nth(3).boundingBox())!
    const labelBox = (await dlg.locator('.filterRow').nth(3).locator('label').boundingBox())!
    const toBox = (await to.boundingBox())!
    await p.touchscreen.tap((labelBox.x + labelBox.width + toBox.x) / 2, rowBox.y + rowBox.height / 2)
    await expect.poll(() => to.evaluate((el) => el === document.activeElement)).toBe(false)
    await to.tap()
  }
  const head = (await dlg.locator('.filterHeading h2').boundingBox())!
  await p.touchscreen.tap(head.x + 12, head.y + 12)
  await expect.poll(() => to.evaluate((el) => el === document.activeElement)).toBe(false)
  expect(await outlineStyle(to)).toBe('none')

  if (browserName === 'chromium') {
    const plat = dlg.getByLabel('Platform')
    await plat.tap()
    await p.keyboard.press('Escape')
    expect(await outlineStyle(plat)).toBe('none')
  }

  // Navigasi keyboard tetap menampilkan ring fokus jelas lalu hilang lagi saat disentuh.
  await dlg.getByRole('button', { name: 'Selesai' }).focus()
  await p.keyboard.press('Tab')
  const plat = dlg.getByLabel('Platform')
  await expect(plat).toBeFocused()
  expect(await outlineStyle(plat)).toBe('solid')
  await p.touchscreen.tap(head.x + 12, head.y + 12)
  await expect.poll(() => plat.evaluate((el) => el === document.activeElement)).toBe(false)
  expect(await outlineStyle(plat)).toBe('none')
})
