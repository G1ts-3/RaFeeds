import { test, expect, type Page, type TestInfo } from '@playwright/test'
import { readFileSync } from 'node:fs'

async function android(page: Page, info: TestInfo) {
  test.skip(info.project.use.browserName !== 'chromium', 'Simulasi WebView Android di Chromium.')
  const origin = 'https://appassets.androidplatform.net'
  const outDir = info.outputPath('viewer')
  const { build } = await import('vite')
  await build({ mode: 'android', envFile: false, logLevel: 'error', build: { outDir } })
  const photo = readFileSync('public/demo/demo_ig_1.webp')
  const video = readFileSync('tests/fixtures/siaran-ts.bin')
  const root = { id: 'rk', name: 'RaKeepsake', mimeType: 'application/vnd.google-apps.folder' }
  const file = (id: string, date = '10', parent = root.id) => ({
    id,
    name: 'ig_post_' + id + '_sabtu_12-12-2026.webp',
    parents: [parent],
    mimeType: 'image/webp',
    version: '1',
    size: String(photo.length),
    createdTime: '2026-12-' + date + 'T12:00:00Z',
    capabilities: { canDownload: true },
  })
  const initial: ReturnType<typeof file>[] = []
  const changes: { fileId: string; file?: ReturnType<typeof file>; removed?: boolean }[] = []
  const upload = (row: ReturnType<typeof file>) => changes.push({ fileId: row.id, file: row })
  const requests: { lists: number; checks: number; hold?: Promise<void> } = { lists: 0, checks: 0 }
  const saved: string[] = []
  const unexpected: string[] = []
  await page.clock.install()
  await page.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname
    if (url.origin !== origin || req.method() !== 'GET' || req.headers().authorization) {
      unexpected.push('Permintaan di luar simulasi')
      return route.abort()
    }
    const json = (data: unknown) => route.fulfill({ json: data })
    if (path === '/save/start') {
      saved.push(url.searchParams.get('id')!)
      return json({ result: 'started' })
    }
    if (path === '/save/state') return json({})
    if (path === '/auth/connect') return json({ status: 'ok', wide: true })
    if (path === '/drive/v3/about') return json({ user: { permissionId: 'uji_sync' } })
    if (path === '/drive/v3/files/rk') return json(root)
    if (path === '/drive/v3/files') {
      if (url.searchParams.get('q')?.includes("name='RaKeepsake'")) return json({ files: [root] })
      requests.lists++
      return json({ files: initial })
    }
    if (path === '/drive/v3/changes/startPageToken') return json({ startPageToken: '0' })
    if (path === '/drive/v3/changes') {
      requests.checks++
      const result = {
        changes: changes.slice(Number(url.searchParams.get('pageToken'))),
        newStartPageToken: String(changes.length),
      }
      await requests.hold
      return json(result)
    }
    if (path.startsWith('/thumb/') || path === '/me')
      return route.fulfill({ body: photo, contentType: 'image/webp' })
    if (path === '/media/siaran') {
      const from = Number(url.searchParams.get('from'))
      const length = Math.min(40000, Number(url.searchParams.get('length')))
      return route.fulfill({
        body: video.subarray(from, from + length),
        contentType: 'application/octet-stream',
      })
    }
    if (path.startsWith('/faces/')) return json({})
    if (path === '/' || /^\/assets\/[\w-]+\.(js|css)$/.test(path))
      return route.fulfill({ path: outDir + (path === '/' ? '/index.html' : path) })
    return route.fulfill({ status: 404 })
  })
  return { origin, initial, changes, file, upload, requests, unexpected, saved, video }
}

test('D04 G02 · unggahan muncul di viewer Android tanpa muat ulang', async ({ page }, info) => {
  const { origin, initial, changes, file, upload, requests, unexpected, video } = await android(page, info)
  initial.push(file('lama', '20'), file('awal', '21'))
  await page.goto(origin)
  const tab = (name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
  const active = page.locator('main[data-at=on]')
  const tiles = active.locator('.tile')
  const banner = page.locator('.fresh')
  await expect(active.locator('article')).toHaveCount(2)
  await tab('Jelajah')
  await expect(tiles).toHaveCount(2)
  // Tanggal file lama. Urutan acak yang sudah tersimpan juga harus memuat ID baru.
  upload(file('tamu'))
  upload(file('luar', '21', 'folder_lain'))
  await page.clock.fastForward(16000)
  await expect(tiles).toHaveCount(3)
  await expect(tiles.first()).toHaveAccessibleName(/tamu/i)
  await tab('Beranda')
  await expect(banner).toHaveText('1 postingan baru')
  const first = await active.locator('article').first().getAttribute('data-post')
  upload(file('datang'))
  await page.clock.fastForward(16000)
  await expect(banner).toHaveText('2 postingan baru')
  await expect(active.locator('article').first()).toHaveAttribute('data-post', first!)
  await banner.click()
  await expect(active.locator('article').first()).toContainText('@datang')
  await expect(active.locator('article').nth(1)).toContainText('@tamu')
  await expect(banner).toHaveCount(0)

  const visible = (show: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
      document.dispatchEvent(new Event('visibilitychange'))
    }, !show)
  await visible(false)
  const before = requests.checks
  upload(file('kembali'))
  await page.clock.fastForward(40000)
  expect(requests.checks).toBe(before)
  await visible(true)
  await expect(banner).toHaveText('1 postingan baru')
  await page.context().setOffline(true)
  await expect(page.getByText(/Kamu sedang offline/)).toBeVisible()
  changes.push({ fileId: 'kembali', removed: true })
  await page.clock.fastForward(45000)
  expect(requests.checks).toBe(before + 1)
  await page.context().setOffline(false)
  await expect(banner).toHaveCount(0)
  await tab('Jelajah')
  await expect(tiles).toHaveCount(4)
  expect(requests.checks).toBe(before + 2)

  // Membaca ulang metadata file lain tidak boleh membuka aliran TS kedua.
  upload({
    ...file('siaran'),
    name: 'tt_live_siaran_sabtu_12-12-2026.ts',
    mimeType: 'video/mp2ts',
    size: String(video.length),
  })
  await page.clock.fastForward(16000)
  await expect(tiles.first()).toHaveAccessibleName(/siaran/i)
  await tiles.first().click()
  const player = active.locator('.stage video')
  const time = () => player.evaluate((el: HTMLVideoElement) => el.currentTime)
  await expect.poll(time).toBeGreaterThan(0.3)
  const src = await player.evaluate((el: HTMLVideoElement) => {
    el.currentTime = 15
    return el.src
  })
  await expect.poll(time).toBeGreaterThan(15.3)
  upload(file('sambil'))
  await page.clock.fastForward(16000)
  await expect(page.locator('main[data-path="/jelajah"] .tile')).toHaveCount(6)
  await expect.poll(time).toBeGreaterThan(16)
  expect(await player.evaluate((el: HTMLVideoElement) => el.src)).toBe(src)
  await page.keyboard.press('Escape')
  await expect(tiles.first()).toHaveAccessibleName(/sambil/i)
  // Nama baru, tetapi ID tetap sama. Tidak ada penambahan jumlah postingan.
  upload({ ...file('sambil'), name: 'ig_post_ubah_sabtu_12-12-2026.webp', version: '2' })
  await page.clock.fastForward(16000)
  await expect(tiles.first()).toHaveAccessibleName(/ubah/i)
  await expect(tiles).toHaveCount(6)

  await tab('Beranda')
  await active.getByRole('link', { name: 'Pengaturan akun' }).click()
  await page.getByLabel('Hemat data').check()
  await expect(page.getByText('Tersimpan di perangkat ini')).toBeVisible()
  const saving = requests.checks
  upload(file('hemat'))
  await page.clock.fastForward(30000)
  expect(requests.checks).toBe(saving)
  await page.clock.fastForward(31000)
  await expect(page.locator('main[data-path="/jelajah"] .tile')).toHaveCount(7)
  expect(requests.checks).toBe(saving + 1)

  // Pengguna meminta sinkronisasi ketika pemeriksaan otomatis belum selesai.
  await active.getByRole('link', { name: 'Sumber dan sinkronisasi' }).click()
  const manual = active.getByRole('button', { name: 'Sinkronkan', exact: true })
  await expect(manual).toBeEnabled()
  let release!: () => void
  requests.hold = new Promise<void>((done) => {
    release = done
  })
  await page.clock.fastForward(61000)
  await expect.poll(() => requests.checks).toBe(saving + 2)
  upload(file('susulan'))
  await manual.click()
  await expect(manual).toBeDisabled()
  expect(requests.checks).toBe(saving + 2)
  requests.hold = undefined
  release()
  await expect(page.locator('main[data-path="/jelajah"] .tile')).toHaveCount(8)
  await expect(manual).toBeEnabled()
  expect(requests.checks).toBe(saving + 3)
  expect(requests.lists).toBe(1)
  expect(unexpected).toEqual([])
})

test('F18 · antrean Android menerima hanya slide terpilih atau seluruh album sesuai urutan', async ({
  page,
}, info) => {
  const { origin, initial, file, upload, saved, video, unexpected } = await android(page, info)
  const slide = (n: number) => ({
    ...file('foto' + n),
    name: 'ig_post_sore_sabtu_12-12-2026_0' + n + '.webp',
  })
  initial.push(
    slide(1),
    {
      ...file('siaran'),
      name: 'ig_post_sore_sabtu_12-12-2026_02.ts',
      mimeType: 'video/mp2ts',
      size: String(video.length),
    },
    slide(4),
    slide(5),
    slide(6),
    slide(7),
  )
  await page.goto(origin)
  const album = page.locator('article')
  const sheet = page.getByRole('dialog', { name: 'Unduh ke perangkat' })
  const one = sheet.getByRole('button', { name: /Slide ini/ })
  await album.getByRole('button', { name: 'Unduh' }).click()
  await sheet.getByRole('button', { name: /Slide 1 dari 6/ }).click()
  await sheet.getByRole('button', { name: 'Pilih slide 6' }).click()
  // Slide terlambat masuk saat dialog terbuka. Pilihan harus tetap mengarah ke foto7.
  upload(slide(3))
  await page.clock.fastForward(16000)
  await expect(sheet.getByRole('button', { name: /Slide 7 dari 7/ })).toBeVisible()
  expect(saved).toEqual([])
  await one.click()
  await expect.poll(() => saved).toEqual(['foto7'])

  await album.getByRole('button', { name: /Perbesar foto 1 dari 7/ }).click()
  const viewer = page.getByRole('dialog', { name: 'Media layar penuh' })
  await page.keyboard.press('ArrowRight')
  await expect(viewer.locator('video')).toBeVisible()
  const trigger = viewer.getByRole('button', { name: 'Unduh', exact: true })
  await trigger.click()
  await expect(sheet.getByRole('button', { name: /Slide 2 dari 7 · Video/ })).toBeVisible()
  await one.click()
  await expect.poll(() => saved).toEqual(['foto7', 'siaran'])
  await trigger.click()
  await sheet.getByRole('button', { name: /Semua slide/ }).click()
  await expect
    .poll(() => saved.slice(2))
    .toEqual(['foto1', 'siaran', 'foto3', 'foto4', 'foto5', 'foto6', 'foto7'])
  await expect(viewer).toContainText('2/7')
  expect(unexpected).toEqual([])
})
