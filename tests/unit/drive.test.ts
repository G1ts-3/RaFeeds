import 'fake-indexeddb/auto'
import { it, expect, vi, afterEach } from 'vitest'
import { drive } from '../../src/data/drive'
import { page } from '../../src/data/db'
import { folder } from '../../src/domain/importer'

afterEach(() => vi.unstubAllGlobals())

it('S01 S03 V02 · sakelar akun, sumber, byte, dan cache simulasi', async () => {
  vi.stubGlobal('window', new EventTarget())
  const data = new Uint8Array([255, 216, 255, 224, 1, 2, 3, 4])
  let moved = false,
    account = 'sim_A',
    delay = false
  let unblock = () => {}
  const blocked = new Promise<void>((resolve) => {
    unblock = resolve
  })
  const root = { id: 'root', name: 'folder', mimeType: folder }
  const file = {
    id: 'photo',
    name: 'ig_post_kota_sabtu_12-12-2026.jpg',
    version: '5',
    mimeType: 'image/jpeg',
    parents: ['root'],
    capabilities: { canDownload: true },
    imageMediaMetadata: { width: 100, height: 100 },
    size: '8',
  }
  const clip = {
    ...file,
    id: 'long',
    name: 'sr_live_kota_sabtu_12-12-2026.mp4',
    mimeType: 'video/mp4',
    size: '99999999',
  }
  const requests: string[] = []
  let complete = 0,
    ranges = 0
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
    requests.push(url.toString())
    expect(url.origin).toBe('https://www.googleapis.com')
    expect(url.toString()).not.toContain('dummy-access')
    expect(init.cache).toBe('no-store')
    expect(init.method).toBe('GET')
    const headers = new Headers(init.headers)
    expect(headers.get('Authorization')).toBe('Bearer dummy-access')
    const key = url.pathname.split('/').pop()
    if (key === 'about') return Response.json({ user: { permissionId: account } })
    if (key === 'startPageToken') return Response.json({ startPageToken: 'start' })
    if (key === 'changes') return Response.json({ newStartPageToken: 'next', changes: [] })
    if (key === 'files')
      return Response.json({
        files: url.searchParams.get('q')?.includes('application/vnd.google-apps.folder')
          ? [{ id: 'rk_auto', name: 'RaKeepsake', mimeType: folder }]
          : [file, clip],
      })
    if (key === 'root') return Response.json(root)
    if (url.searchParams.get('alt') !== 'media') {
      if (delay) await blocked
      return Response.json(key === 'long' ? clip : { ...file, parents: moved ? ['other'] : file.parents })
    }
    const range = headers.get('Range')
    if (range) {
      ranges++
      return new Response(data.slice(0, 2), {
        status: 206,
        headers: {
          'content-type': clip.mimeType,
          'content-length': '2',
          'content-range': 'bytes ' + range.slice(6) + '/' + clip.size,
        },
      })
    }
    complete++
    return new Response(data, { headers: { 'content-type': 'image/jpeg' } })
  })
  const a = await drive('dummy-access', 3600, async () => [])
  const signal = new AbortController().signal
  try {
    expect(await a.discover()).toEqual(['rk_auto'])
    await a.select(['root'])
    expect((await a.sync(() => {})).added).toBe(2)
    const items = (await page(a.db)).items
    const photo = items.find((p) => p.kind === 'post')!,
      record = items.find((p) => p.kind === 'live')!
    expect(photo.id).not.toBe(file.id)
    await a.db.put('marks', { favorite: true }, photo.id)
    const lease = await a.open(photo.assets[0], signal)
    expect(lease.src).toMatch(/^blob:/)
    lease.dispose()
    await expect(a.open(record.assets[0], signal)).rejects.toThrow('Media besar')
    await a.probe(record.assets[0], signal)
    expect(ranges).toBe(3)
    expect(complete).toBe(1)
    moved = true
    await expect(a.open(photo.assets[0], signal)).rejects.toThrow()
    expect(complete).toBe(1)
    moved = false
    delay = true
    const pending = a.open(photo.assets[0], signal)
    await a.close(true)
    account = 'sim_B'
    const b = await drive('dummy-access', 3600, async () => [])
    try {
      expect(b.roots).toEqual([])
      expect(await b.db.count('posts')).toBe(0)
      expect(await b.db.count('marks')).toBe(0)
      unblock()
      await expect(pending).rejects.toThrow()
      expect(complete).toBe(1)
      expect(requests.length).toBeGreaterThan(10)
    } finally {
      await b.close(true)
    }
  } finally {
    unblock()
    if (!a.signal.aborted) await a.close(true)
  }
})
