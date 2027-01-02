import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'

/** MP4 fiktif dengan mdat 64-bit. Ruang kosong sebelum sampel tidak pernah dialokasikan. */
function sparseMp4() {
  const original = readFileSync('public/demo/demo_live_1.mp4')
  const dataStart = original.indexOf('mdat') + 4
  const data = original.subarray(dataStart)
  const size = 9 * 2 ** 30,
    offset = size - data.length
  function rewrite(input: Buffer): Buffer {
    const parts: Buffer[] = []
    for (let i = 0; i < input.length;) {
      const n = input.readUInt32BE(i)
      if (n < 8 || i + n > input.length) throw Error('Kotak MP4 fixture tidak sesuai')
      const type = input.toString('ascii', i + 4, i + 8)
      let body = input.subarray(i + 8, i + n)
      const head = Buffer.from(input.subarray(i, i + 8))
      if (type === 'stco') {
        head.write('co64', 4)
        const count = body.readUInt32BE(4)
        const table = Buffer.alloc(8 + 8 * count)
        body.copy(table, 0, 0, 8)
        for (let j = 0; j < count; j++)
          table.writeBigUInt64BE(BigInt(offset + body.readUInt32BE(8 + j * 4) - dataStart), 8 + j * 8)
        body = table
      } else if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(type)) body = rewrite(body)
      head.writeUInt32BE(body.length + 8)
      parts.push(head, body)
      i += n
    }
    return Buffer.concat(parts)
  }
  const head = rewrite(original.subarray(0, dataStart - 8))
  const mdat = Buffer.alloc(16)
  mdat.writeUInt32BE(1)
  mdat.write('mdat', 4)
  mdat.writeBigUInt64BE(BigInt(size - head.length), 8)
  const prefix = Buffer.concat([head, mdat])
  return {
    size,
    read: (at: number, length: number) => {
      const b = Buffer.alloc(length)
      if (at < prefix.length) prefix.copy(b, 0, at)
      if (at + length > offset) data.copy(b, Math.max(0, offset - at), Math.max(0, at - offset))
      return b
    },
  }
}

test('D09 V02 · YouTube dari Drive, filter, putar MP4 9 GiB dan lanjut menonton', async ({
  page,
  browserName,
}, info) => {
  test.skip(browserName !== 'chromium', 'Jembatan WebView Android')
  const outDir = info.outputPath('viewer')
  const { build } = await import('vite')
  await build({ mode: 'android', envFile: false, logLevel: 'error', build: { outDir } })
  const movie = sparseMp4()
  const root = { id: 'rk', name: 'RaKeepsake', mimeType: 'application/vnd.google-apps.folder' }
  const img = readFileSync('public/demo/demo_ig_1.webp')
  const video = {
    id: 'movie',
    name: 'yt_post_yt_post_Nama Kanal_sabtu_12-12-2026_Judul Konser.mp4',
    version: '1',
    mimeType: 'video/mp4',
    size: String(movie.size),
    parents: ['rk'],
    capabilities: { canDownload: true },
    videoMediaMetadata: { width: 640, height: 360, durationMillis: '14400000' },
  }
  const starts: number[] = [],
    unexpected: string[] = [],
    saved: string[] = []
  // Server loopback juga melayani skrip service worker yang diminta langsung oleh browser.
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://localhost')
    const path = url.pathname
    function json(data: unknown) {
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    if (req.method !== 'GET' || req.headers.authorization) {
      unexpected.push('akses')
      res.writeHead(403).end()
      return
    }
    if (path === '/' || /^\/assets\/[\w-]+\.(css|js)$/.test(path)) {
      const type = path === '/' ? 'text/html' : path.endsWith('.js') ? 'text/javascript' : 'text/css'
      if (/^\/assets\/video-worker-[a-zA-Z0-9_-]+\.js$/.test(path)) {
        res.setHeader('Service-Worker-Allowed', '/')
        res.setHeader('Content-Security-Policy', "default-src 'none'")
      }
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' })
      res.end(readFileSync(outDir + (path === '/' ? '/index.html' : path)))
      return
    }
    if (path === '/auth/connect') return json({ status: 'ok', wide: true })
    if (path === '/drive/v3/about') return json({ user: { permissionId: 'sim_youtube' } })
    if (path === '/drive/v3/files/rk') return json(root)
    if (path === '/drive/v3/files')
      return json({
        files: url.searchParams.get('q')?.includes("name='RaKeepsake'")
          ? [root]
          : [
              video,
              {
                id: 'face',
                name: 'yt_avatar_Nama Kanal.webp',
                mimeType: 'image/webp',
                size: String(img.length),
                parents: ['rk'],
                capabilities: { canDownload: true },
                imageMediaMetadata: { width: 192, height: 192 },
              },
              {
                ...video,
                id: 'pic',
                name: 'ig_post_nara_sabtu_12-12-2026.jpg',
                mimeType: 'image/jpeg',
                size: String(img.length),
              },
            ],
      })
    if (path === '/drive/v3/changes/startPageToken') return json({ startPageToken: '0' })
    if (path === '/drive/v3/changes') return json({ newStartPageToken: '1', changes: [] })
    if (path === '/me' || path.startsWith('/thumb/')) {
      res.writeHead(200, { 'Content-Type': 'image/webp' })
      res.end(img)
      return
    }
    if (path === '/save/start') {
      saved.push(url.searchParams.get('id')!)
      return json({ result: 'started' })
    }
    if (path === '/save/state' || path === '/faces/list') return json({})
    if (path === '/faces/get' && ['instagram', 'youtube'].includes(url.searchParams.get('p') ?? ''))
      return json({ status: 'fresh' })
    if (path === '/media/movie') {
      const at = Number(url.searchParams.get('from')),
        length = Number(url.searchParams.get('length'))
      if (
        !req.headers.range &&
        Number.isSafeInteger(at) &&
        at >= 0 &&
        length > 0 &&
        length <= 16 * 1024 * 1024 &&
        at + length <= movie.size &&
        starts.length < 12
      ) {
        starts.push(at)
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': length })
        res.end(movie.read(at, length))
        return
      }
    }
    if (!path.startsWith('/icons/') && path !== '/favicon.ico') unexpected.push(path)
    res.writeHead(404).end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Server uji belum siap')
  const origin = 'http://127.0.0.1:' + address.port
  try {
    await page.route('**/*', (route) => {
      if (new URL(route.request().url()).origin === origin) return route.continue()
      unexpected.push('di luar origin')
      return route.abort()
    })
    await page.goto(origin)
    const active = page.locator('main[data-at=on]')
    const post = active.locator('article').filter({ hasText: 'Judul Konser' })
    await expect(post.locator('.author b')).toHaveText('Nama Kanal')
    await expect(post.locator('.author .avatar')).toHaveAttribute('src', /^\/thumb\/face\?/)
    await expect(post.locator('.author')).toContainText('YouTube')
    await expect(post.locator('.badge')).toHaveText('4:00:00')
    await post.getByRole('button', { name: 'Unduh' }).click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Unduh.*9 GB/ })
      .click()
    await expect.poll(() => saved).toEqual(['movie'])
    await post.locator('.author').click()
    await expect(active.locator('.profile h2')).toHaveText('Nama Kanal')
    await expect(active.locator('.profile .avatar')).toHaveAttribute('src', /^\/thumb\/face\?/)
    await expect(active.locator('.channels')).toContainText('YouTube')
    await expect(active.locator('.tile')).toHaveCount(1)
    await page.goBack()
    await page.getByRole('navigation').getByRole('link', { name: 'Jelajah' }).click()
    await active.getByRole('button', { name: 'Filter', exact: true }).click()
    const filters = page.getByRole('dialog', { name: 'Filter Jelajah' })
    await expect(filters).toBeVisible()
    await filters.getByLabel('Platform').selectOption('youtube')
    await expect(
      filters
        .getByRole('combobox', { name: 'Kanal', exact: true })
        .getByRole('option', { name: 'Nama Kanal' }),
    ).toHaveText('Nama Kanal')
    await filters.getByRole('button', { name: 'Selesai' }).click()
    await expect(filters).toBeHidden()
    await expect(active.locator('.tile')).toHaveCount(1)
    expect(starts).toEqual([])
    await active.locator('.tile').click()
    const player = active.locator('.panel.on')
    const movieEl = player.locator('video')
    await expect(player.locator('.copy')).toContainText('YouTube')
    await expect(player.locator('.copy a b')).toHaveText('Nama Kanal')
    await expect(player.locator('.copy')).not.toContainText('Live Replay')
    const time = () => movieEl.evaluate((v: HTMLVideoElement) => v.currentTime)
    await expect.poll(time).toBeGreaterThan(0.15)
    // URL pemutar tidak memuat ID Drive dan hanya melayani permintaan elemen video.
    const local = await movieEl.getAttribute('src')
    expect(local).toMatch(/^\/__video\/[a-f0-9-]{36}$/)
    expect(await page.evaluate(async (url) => (await fetch(url)).status, local!)).toBe(403)
    expect(starts[0]).toBe(0)
    expect(starts.some((start) => start > 2 ** 32)).toBe(true)
    await movieEl.evaluate((v: HTMLVideoElement) => {
      v.currentTime = 24
    })
    await expect.poll(time).toBeGreaterThan(24.25)
    await page.keyboard.press('Escape')
    await page.getByRole('navigation').getByRole('link', { name: 'Koleksi' }).click()
    await expect(active.locator('.continue')).toContainText('Judul Konser')
    await active.locator('.continue a').first().click()
    await expect.poll(time).toBeGreaterThan(24)
    await expect.poll(() => movieEl.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(1)
    expect(unexpected).toEqual([])
  } finally {
    server.close()
    server.closeAllConnections()
  }
})
