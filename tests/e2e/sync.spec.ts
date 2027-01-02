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
  const seeks: number[] = []
  let position = 8
  const surfaces: {
    file: string | null
    stop: boolean
    width: number
    viewport: number
    peek: boolean
    type: string | null
  }[] = []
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
    if (path.startsWith('/mkv-surface/')) {
      if (url.searchParams.has('state'))
        return json({ state: { time: position, duration: 40, ready: true, buffering: false, ended: false } })
      if (url.searchParams.has('seek')) {
        const ms = Number(url.searchParams.get('seek'))
        seeks.push(ms)
        position = ms / 1000
        return json({})
      }
      surfaces.push({
        file: url.searchParams.get('id'),
        stop: url.searchParams.has('stop'),
        width: Number(url.searchParams.get('w')),
        viewport: Number(url.searchParams.get('vw')),
        peek: url.searchParams.get('peek') === '1',
        type: url.searchParams.get('type'),
      })
      return json({})
    }
    if (path === '/save/start') {
      saved.push(url.searchParams.get('id')!)
      return json({ result: 'started' })
    }
    if (path === '/save/state') return json({})
    if (path === '/auth/connect') return json({ status: 'ok', wide: true })
    if (path === '/drive/v3/about') return json({ user: { permissionId: 'uji_sync' } })
    if (path === '/drive/v3/files/rk') return json(root)
    if (path === '/drive/v3/files/videoMKV' || path === '/drive/v3/files/videoYT')
      return json(initial.find((r) => path.endsWith('/' + r.id)))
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
    if (path.startsWith('/media/siaran')) {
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
  return { origin, initial, changes, file, upload, requests, unexpected, saved, video, surfaces, seeks }
}

test('V05 · pratinjau MKV, putar di layar RaFeeds dan geser ke postingan lain', async ({ page }, info) => {
  const { origin, initial, file, surfaces, unexpected } = await android(page, info)
  await page.addInitScript(() => {
    // Redmi 9T melaporkan innerWidth 392 dan area video selebar 392,73 CSS px.
    const measure = HTMLElement.prototype.getBoundingClientRect
    HTMLElement.prototype.getBoundingClientRect = function () {
      const rect = measure.call(this)
      return this.classList.contains('mkvStageWindow')
        ? new DOMRect(rect.x, rect.y, rect.width + 0.73, rect.height)
        : rect
    }
  })
  initial.push(file('berikutnya'), {
    ...file('videoMKV', '24'),
    name: 'yt_post_Nama Kanal_sabtu_12-12-2026_Uji MKV.mkv',
    mimeType: 'application/octet-stream',
    size: '9663676416',
  })
  await page.goto(origin)
  await page.getByRole('navigation').getByRole('link', { name: 'Jelajah' }).click()
  const active = page.locator('main[data-at=on]')
  await active.getByRole('button', { name: 'Terbaru', exact: true }).click()
  const tile = active.locator('.tile').first()
  await expect(tile).toHaveAccessibleName('Nama Kanal · Uji MKV')
  await tile.hover()
  await page.mouse.down()
  await page.clock.runFor(450)
  await expect(page.getByRole('dialog', { name: 'Pratinjau postingan' })).toBeVisible()
  await page.mouse.up()
  await expect.poll(() => surfaces.some((p) => p.file === 'videoMKV' && p.width > 0 && p.peek)).toBe(true)
  await page.keyboard.press('Escape')
  await expect.poll(() => surfaces.some((p) => p.stop)).toBe(true)
  await tile.click()
  await expect.poll(() => surfaces.filter((p) => p.file === 'videoMKV' && !p.peek).length).toBe(1)
  const full = surfaces.find((p) => p.file === 'videoMKV' && !p.peek)!
  expect(full.width).toBe(full.viewport)
  const panel = active.locator('.panel.on')
  await expect(panel.getByRole('button', { name: 'Kembali' })).toBeVisible()
  await expect(panel.getByRole('slider', { name: 'Posisi video' })).toBeVisible()
  const [stage, media, top, bottom, sideActions] = await Promise.all(
    ['.stage', '.mkvStageWindow', '.viewerTop', '.viewerBottom', '.sideActions'].map((selector) =>
      panel.locator(selector).boundingBox(),
    ),
  )
  expect(media!.width).toBeCloseTo(stage!.width, 1)
  expect(media!.height).toBeCloseTo(stage!.height, 1)
  expect(top!.y).toBeGreaterThanOrEqual(media!.y)
  expect(bottom!.y + bottom!.height).toBeLessThanOrEqual(media!.y + media!.height + 1)
  expect(sideActions!.x + sideActions!.width).toBeGreaterThan(stage!.x + stage!.width * 0.7)
  await page.evaluate(() => {
    const modal = document.createElement('dialog')
    modal.dataset.test = 'interupsi'
    document.body.append(modal)
    modal.showModal()
  })
  await expect.poll(() => surfaces.at(-1)?.width).toBe(0)
  await page.evaluate(() => document.querySelector('dialog[data-test="interupsi"]')?.remove())
  await expect.poll(() => surfaces.at(-1)?.width).toBe(full.viewport)
  await page.keyboard.press('ArrowDown')
  await expect(active.locator('.panel.on .copy')).toContainText('@berikutnya')
  await expect.poll(() => surfaces.filter((p) => p.stop).length).toBe(2)
  expect(unexpected).toEqual([])
})

test('V05 · tekan-tahan membuka pratinjau native untuk YouTube MP4 panjang', async ({ page }, info) => {
  const { origin, initial, file, surfaces, unexpected } = await android(page, info)
  initial.push({
    ...file('videoYT'),
    name: 'yt_post_Studio_sabtu_12-12-2026_Pratinjau panjang.mp4',
    mimeType: 'video/mp4',
    size: '9663676416',
  })
  await page.goto(origin)
  await page.getByRole('navigation').getByRole('link', { name: 'Jelajah' }).click()
  const tile = page.locator('main[data-at=on] .tile')
  await tile.hover()
  await page.mouse.down()
  await page.clock.runFor(450)
  const preview = page.getByRole('dialog', { name: 'Pratinjau postingan' })
  await expect(preview.getByRole('button', { name: 'Buka video' })).toBeVisible()
  await page.mouse.up()
  await expect
    .poll(() => surfaces.some((p) => p.file === 'videoYT' && p.width > 0 && p.peek && p.type === 'mp4'))
    .toBe(true)
  await page.clock.runFor(550)
  await expect(preview.locator('.author')).toContainText('00:32')
  await page.keyboard.press('Escape')
  await expect(preview).toBeHidden()
  await expect.poll(() => surfaces.some((p) => p.stop)).toBe(true)
  expect(unexpected).toEqual([])
})

test('V05 · ketuk dua kali kanan kiri pada MKV melompat 5 detik dan berlanjut', async ({
  page,
  context,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { origin, initial, file, surfaces, seeks, unexpected } = await android(page, info)
  initial.push({
    ...file('videoMKV'),
    name: 'yt_post_jkt48_sabtu_12-12-2026_Konser 4 Jam.mkv',
    mimeType: 'application/octet-stream',
    size: '9663676416',
  })
  const cdp = await context.newCDPSession(page)
  const taps = async (x: number, y: number, count: number) => {
    for (let i = 0; i < count; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await page.clock.runFor(90)
    }
  }
  await page.goto(origin)
  await page.getByRole('navigation').getByRole('link', { name: 'Jelajah' }).click()
  const active = page.locator('main[data-at=on]')
  await active.locator('.tile').first().click()
  await expect.poll(() => surfaces.some((p) => p.file === 'videoMKV' && !p.peek)).toBe(true)
  const panel = active.locator('.panel.on')
  await page.clock.runFor(450)
  await expect(panel.getByRole('slider', { name: 'Posisi video' })).toHaveValue('8')
  await expect(panel.locator('.sideActions').getByRole('button', { name: 'Jeda' })).toBeVisible()

  // Ketuk kanan beruntun (+5 lalu +10 detik) tanpa menjeda video.
  await taps(310, 380, 3)
  await expect(panel.locator('.jump.ahead')).toHaveText('10 detik')
  expect(seeks).toEqual([13000, 18000])
  await expect(panel.getByRole('slider', { name: 'Posisi video' })).toHaveValue('18')
  await page.clock.runFor(700)
  await expect(panel.locator('.sideActions').getByRole('button', { name: 'Jeda' })).toBeVisible()

  // Ketuk kiri dua kali (-5 detik).
  await taps(70, 380, 2)
  await expect(panel.locator('.jump.back')).toHaveText('5 detik')
  expect(seeks).toEqual([13000, 18000, 13000])
  await expect(panel.getByRole('slider', { name: 'Posisi video' })).toHaveValue('13')
  await page.clock.runFor(700)

  // Satu ketukan setelah jeda tetap menjeda video.
  await taps(70, 380, 1)
  await page.clock.runFor(350)
  await expect(panel.locator('.sideActions').getByRole('button', { name: 'Putar' })).toBeVisible()
  expect(unexpected).toEqual([])
})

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
  const previous = requests.checks
  await page.clock.fastForward(20000)
  expect(requests.checks).toBe(previous)
  await page.clock.fastForward(11000)
  await expect(tiles).toHaveCount(3)
  await expect(tiles.first()).toHaveAccessibleName(/tamu/i)
  await tab('Beranda')
  await expect(banner).toHaveText('1 postingan baru')
  const first = await active.locator('article').first().getAttribute('data-post')
  upload(file('datang'))
  await page.clock.fastForward(31000)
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
  await page.clock.fastForward(31000)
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
  await page.clock.fastForward(31000)
  await expect(page.locator('main[data-path="/jelajah"] .tile')).toHaveCount(6)
  await expect.poll(time).toBeGreaterThan(16)
  expect(await player.evaluate((el: HTMLVideoElement) => el.src)).toBe(src)
  await page.keyboard.press('Escape')
  await expect(tiles.first()).toHaveAccessibleName(/sambil/i)
  // Nama baru, tetapi ID tetap sama. Tidak ada penambahan jumlah postingan.
  upload({ ...file('sambil'), name: 'ig_post_ubah_sabtu_12-12-2026.webp', version: '2' })
  await page.clock.fastForward(31000)
  await expect(tiles.first()).toHaveAccessibleName(/ubah/i)
  await expect(tiles).toHaveCount(6)

  await tab('Beranda')
  await active.getByRole('link', { name: 'Pengaturan akun' }).click()
  await page.getByLabel('Hemat data').check()
  await expect(page.getByText('Tersimpan di perangkat ini')).toBeVisible()
  const saving = requests.checks
  upload(file('hemat'))
  await page.clock.fastForward(20000)
  expect(requests.checks).toBe(saving)
  await page.clock.fastForward(11000)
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
  await page.clock.fastForward(31000)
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

test('D08 · buka ulang, refresh setiap menu dan sisipkan video baru tanpa memulai ulang pemutar', async ({
  page,
}, info) => {
  const { origin, initial, file, upload, requests, unexpected, video } = await android(page, info)
  const clip = (id: string) => ({
    ...file(id),
    name: 'tt_post_' + id + '_sabtu_12-12-2026.ts',
    mimeType: 'video/mp2ts',
    size: String(video.length),
  })
  initial.push(file('awal'), clip('siaran'))
  const tab = (name: string) => page.getByRole('navigation').getByRole('link', { name, exact: true }).click()
  const active = page.locator('main[data-at=on]')
  const button = active.getByRole('button', { name: 'Muat ulang' })
  const cdp = await page.context().newCDPSession(page)
  const pull = async () => {
    await page.waitForTimeout(400)
    const expected = requests.checks + 1
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 240 }] })
    for (let i = 1; i <= 8; i++)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: 180, y: 240 + i * 30 }],
      })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(() => requests.checks).toBe(expected)
    await expect(button).toBeEnabled()
  }
  const refresh = async () => {
    const expected = requests.checks + 1
    await button.click()
    await expect.poll(() => requests.checks).toBe(expected)
    await expect(button).toBeEnabled()
  }
  await page.goto(origin)
  await expect(active.locator('article').first()).toBeVisible()
  const before = requests.checks
  upload(file('buka'))
  await page.reload()
  await expect(page.locator('.fresh')).toHaveText('1 postingan baru')
  expect(requests.checks).toBe(before + 1)
  upload(file('beranda'))
  await refresh()
  await expect(active.locator('article').first()).toContainText('@beranda')
  await expect(page.locator('.fresh')).toHaveCount(0)
  await tab('Jelajah')
  upload(file('jelajah'))
  await refresh()
  await expect(active.locator('.tile').first()).toHaveAccessibleName(/jelajah/i)
  await tab('Koleksi')
  upload(file('koleksi'))
  await refresh()
  await expect(active.getByRole('heading', { name: 'Koleksi' })).toBeVisible()
  await pull()
  await tab('Video')
  const player = active.locator('.panel.on')
  await expect(player.locator('.copy b')).toHaveText('@siaran')
  const stream = player.locator('video')
  await expect.poll(() => stream.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0.2)
  const url = await stream.getAttribute('src')
  await pull()
  upload(clip('siarandua'))
  await refresh()
  await expect(player.locator('.copy b')).toHaveText('@siaran')
  await expect(stream).toHaveAttribute('src', url!)
  await expect(active.locator('.panel:not(.on) .copy b').first()).toHaveText('@siarandua')
  await page.keyboard.press('ArrowDown')
  await expect(player.locator('.copy b')).toHaveText('@siarandua')
  await tab('Jelajah')
  await expect(active.locator('.tile')).toHaveCount(7)
  expect(requests.lists).toBe(1)
  expect(unexpected).toEqual([])
})

test('D08 · keluar saat Drive masih menunggu lalu lanjut segera dari indeks terakhir', async ({
  page,
}, info) => {
  const { origin, initial, file, upload, requests, unexpected } = await android(page, info)
  initial.push(file('awal'))
  await page.goto(origin)
  await expect(page.locator('article').first()).toBeVisible()
  const before = requests.checks
  let release!: () => void
  requests.hold = new Promise<void>((done) => {
    release = done
  })
  await page.clock.fastForward(31000)
  await expect.poll(() => requests.checks).toBe(before + 1)
  const hidden = (value: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value })
      document.dispatchEvent(new Event('visibilitychange'))
    }, value)
  await hidden(true)
  upload(file('kembali'))
  await page.clock.fastForward(95000)
  expect(requests.checks).toBe(before + 1)
  requests.hold = undefined
  await hidden(false)
  // Respons lama masih ditahan. Pemeriksaan baru harus bisa berjalan tanpa menunggunya.
  await expect(page.locator('.fresh')).toHaveText('1 postingan baru')
  release()
  requests.hold = new Promise<void>((done) => {
    release = done
  })
  await page.clock.fastForward(31000)
  await expect.poll(() => requests.checks).toBe(before + 3)
  // Muat ulang selama pemeriksaan membawa unggahan yang masuk setelah permintaan pertama.
  upload(file('susulan'))
  const active = page.locator('main[data-at=on]')
  const button = active.getByRole('button', { name: 'Muat ulang' })
  await button.click()
  await expect(button).toBeDisabled()
  expect(requests.checks).toBe(before + 3)
  requests.hold = undefined
  release()
  await expect(active.locator('article').first()).toContainText('@susulan')
  await expect(page.locator('.fresh')).toHaveCount(0)
  expect(requests.checks).toBe(before + 4)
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
  await page.clock.fastForward(31000)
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
