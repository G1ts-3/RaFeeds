import { test, expect, type Page } from '@playwright/test'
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
  await button(p, 'Slide berikutnya').click()
  await button(p, 'Slide berikutnya').click()
  await expect(first).toContainText('3/4')
  await first.getByRole('button', { name: 'Simpan' }).click()
  await p.locator('[data-post=B]').getByRole('button', { name: 'Favorit' }).click()
  await p.evaluate(() => scrollTo(0, 77))
  const y = await position(p)
  await first.locator('.author').click()
  await expect(p.getByText('3 arsip · 1 kanal')).toBeVisible()
  await button(p, 'Kembali').click()
  await expect(first).toContainText('3/4')
  await expect.poll(() => position(p)).toBe(y)
  await p.reload()
  await expect(first.getByRole('button', { name: 'Simpan' })).toHaveAttribute('aria-pressed', 'true')
  await tab(p, 'Koleksi')
  await expect(p.locator('.tile')).toHaveCount(1)
  await expect(p.locator('.tile')).toHaveAttribute('href', '/post/B')
  await button(p, 'Tersimpan').click()
  await expect(p.locator('.tile')).toHaveAttribute('href', '/post/A')
  await p.locator('.tile').click()
  await expect(p.getByRole('dialog')).toContainText('3/4')
  await button(p, 'Simpan').click()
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
  await expect(p.locator('.tile')).toHaveCount(4)
  await button(p, 'Pisahkan kanal').click()
  await p.locator('dialog select').selectOption('c2')
  await button(p, 'Konfirmasi pemisahan').click()
  await expect(p.locator('.tile')).toHaveCount(3)
  await tab(p, 'Jelajah')
  const q = p.getByRole('searchbox')
  await q.fill('NARA_KOTA')
  await expect(p.locator('.tile')).toHaveCount(1)
  await q.fill('hujan')
  await expect(p.locator('.tile')).toHaveAttribute('href', '/post/A')
  await q.fill('zzz')
  await expect(p.getByText('Belum ada yang cocok.')).toBeVisible()
  await button(p, 'Reset filter').first().click()
  await expect(p.locator('.tile')).toHaveCount(8)
})
test('F07 · live, seek, lanjut, riwayat', async ({ page: p }) => {
  await demo(p)
  test.skip(
    p.context().browser()?.browserType().name() === 'webkit' && !(await videoSupport(p)),
    'Browser pengujian menolak MP4 lokal, periksa V03.',
  )
  await p.locator('[data-post=G] .mediaBtn').click()
  await button(p, 'Putar').click()
  const v = p.locator('video')
  await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.duration)).toBe(48)
  await v.evaluate((el: HTMLVideoElement) => {
    el.pause()
    el.currentTime = 12
  })
  await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeCloseTo(12, 0)
  await button(p, 'Kembali').click()
  await tab(p, 'Koleksi')
  await p.locator('.continue a').first().click()
  await button(p, 'Lanjut 00:12').click()
  await expect.poll(() => v.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThanOrEqual(12)
  await button(p, 'Kembali').click()
  await button(p, 'Riwayat').click()
  await button(p, 'Hapus riwayat perangkat ini').click()
  await button(p, 'Batal').click()
  await expect(p.locator('.tile').first()).toBeVisible()
  await button(p, 'Hapus riwayat perangkat ini').click()
  await button(p, 'Hapus riwayat').click()
  await expect(p.locator('.tile')).toHaveCount(0)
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
  for (let i = 0; i < 30; i++) {
    await p.keyboard.press(i % 2 ? 'ArrowUp' : 'ArrowDown')
    await expect(p.locator('.copy')).toContainText(i % 2 ? 'Lampu mulai menyala.' : 'Menjelang malam.')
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
  await expect(p.locator('.tile')).toHaveCount(3)
  await context.setOffline(true)
  await p.reload()
  await expect(p.locator('.status')).toContainText('offline')
  await expect(p.locator('.tile')).toHaveCount(3)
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
    await expect(p.locator('[data-post=A] .picture img')).toBeInViewport()
  }
})
