import 'fake-indexeddb/auto'
import { it, expect, vi, afterEach } from 'vitest'
import { drive } from '../../src/data/drive'
import { page, replacePosts } from '../../src/data/db'
import { assemble, folder, mediaVersion } from '../../src/domain/importer'

afterEach(() => vi.unstubAllGlobals())

it.each([8, 9])(
  'D09 · awalan akun yt_post_ di indeks %i hilang sebelum Drive tersambung',
  async (version) => {
    vi.stubGlobal('window', new EventTarget())
    vi.stubGlobal('location', { origin: 'https://app.test' })
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const user = { permissionId: 'sim_yt_account_' + version }
    const root = { id: 'rk', name: 'RaKeepsake', mimeType: folder, roots: ['rk'] }
    const movie = {
      id: 'yt1',
      name: (version === 9 ? 'yt_post_' : '') + 'yt_post_usrname_sabtu_12-12-2026_Konser.mp4',
      version: '3',
      mimeType: 'video/mp4',
      parents: ['rk'],
      roots: ['rk'],
      capabilities: { canDownload: true },
    }
    const before = await drive(null, undefined, undefined, user)
    const { db } = before
    const { posts, routes } = assemble([movie])
    const previous = posts[0].channel
    const account = 'yt_post_usrname'
    routes.delete(JSON.stringify(['channel', 'rk', 'youtube', previous.handle]))
    Object.assign(previous, {
      name: account,
      handle: account,
      platform: version === 8 ? 'lain' : 'youtube',
      guess: true,
    })
    routes.set(JSON.stringify(['channel', 'rk', previous.platform, account]), previous.id)
    await replacePosts(db, posts)
    await db.put('marks', { saved: true }, posts[0].id)
    for (const file of [root, movie]) await db.put('nodes', file, file.id)
    await db.put('sync', ['rk'], 'roots')
    await db.put('sync', routes, 'routes')
    await db.put(
      'sync',
      { fingerprint: JSON.stringify(['rk']), cursor: 'before', limited: false },
      'complete',
    )
    await db.put('sync', version, 'built')
    await before.close(false)
    const after = await drive(null, undefined, undefined, user)
    try {
      const result = await page(after.db, { platform: 'youtube', q: 'usrname' })
      expect(result.items).toHaveLength(1)
      expect(result.items[0].channel).toMatchObject({ id: previous.id, name: 'usrname', handle: 'usrname' })
      expect((await after.db.get('channels', previous.id))?.name).toBe('usrname')
      expect((await page(after.db, { q: 'yt_post_usrname' })).items).toHaveLength(0)
      expect(await after.db.get('marks', result.items[0].id)).toEqual({ saved: true })
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      await after.close(true)
    }
  },
)

it('D09 · indeks lama mengenali YouTube tanpa menghapus tanda, progres atau kanal lain', async () => {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('location', { origin: 'https://app.test' })
  const root = { id: 'rk', name: 'RaKeepsake', mimeType: folder, roots: ['rk'] }
  const movie = {
    id: 'yt1',
    name: 'yt_post_Nama Kanal_sabtu_12-12-2026_Judul Konser.mp4',
    size: '9663676416',
    version: '3',
    mimeType: 'video/mp4',
    parents: ['rk'],
    roots: ['rk'],
    capabilities: { canDownload: true },
  }
  const photo = { ...movie, id: 'ig1', mimeType: 'image/jpeg', name: 'ig_post_nara_sabtu_12-12-2026.jpg' }
  const user = { permissionId: 'sim_upgrade' }
  vi.stubGlobal('fetch', async (url: URL | string) => {
    if (typeof url === 'string' && url.startsWith('/auth/connect'))
      return Response.json({ status: 'ok', wide: true })
    if (url instanceof URL) {
      if (url.pathname.endsWith('/about')) return Response.json({ user })
      if (url.pathname.endsWith('/changes')) return Response.json({ changes: [], newStartPageToken: 'next' })
      if (url.searchParams.get('q')?.includes("name='RaKeepsake'")) return Response.json({ files: [root] })
    }
    throw Error('Tidak perlu membaca ulang folder atau media')
  })
  const s = await drive(null, undefined, undefined, user)
  try {
    const { db } = s
    s.roots = ['rk']
    const old = assemble([{ ...movie, name: 'nama_lama.mp4' }, photo])
    const prior = old.posts.find((p) => p.assets[0].id === movie.id)!
    const ig = old.posts.find((p) => p.assets[0].id === photo.id)!
    await replacePosts(db, old.posts)
    const mark = {
      favorite: true,
      saved: true,
      progress: { id: movie.id, version: '3', time: 10800, duration: 14400, updated: 1 },
    }
    await db.put('marks', mark, prior.id)
    for (const file of [root, movie, photo]) await db.put('nodes', file, file.id)
    await db.put('sync', old.routes, 'routes')
    await db.put(
      'sync',
      { fingerprint: JSON.stringify(['rk']), cursor: 'before', limited: false },
      'complete',
    )
    await db.put('sync', mediaVersion, 'media')
    await db.put('sync', true, 'wide')
    await db.put('sync', 8, 'built')
    expect((await s.sync(() => {})).changed).toBe(true)
    const { items } = await page(db, { platform: 'youtube', q: 'Judul Konser' })
    expect(items.map((p) => p.id)).toEqual([prior.id])
    expect(await db.get('marks', prior.id)).toEqual(mark)
    expect((await db.get('posts', ig.id))?.channel.id).toBe(ig.channel.id)
    expect((await s.sync(() => {})).changed).toBe(false)
  } finally {
    await s.close(true)
  }
})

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

it('D01 V02 · Android memakai proxy lokal, sumber otomatis dan video dialirkan', async () => {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('location', { origin: 'https://app.test' })
  let folders: string[] = []
  const clip = {
    id: 'big',
    name: 'sr_live_kota_sabtu_12-12-2026.mp4',
    version: '5',
    mimeType: 'video/mp4',
    parents: ['rk1'],
    capabilities: { canDownload: true },
    size: '3000000000',
  }
  vi.stubGlobal('fetch', async (url: URL, init: RequestInit) => {
    expect(url.origin).toBe('https://app.test')
    expect(new Headers(init.headers).has('Authorization')).toBe(false)
    const key = url.pathname.split('/').pop()!
    if (key === 'about') return Response.json({ user: { permissionId: 'sim_android' } })
    if (key === 'startPageToken') return Response.json({ startPageToken: 'start' })
    if (key === 'changes') return Response.json({ newStartPageToken: 'next', changes: [] })
    if (key === 'files')
      return Response.json({
        files: url.searchParams.get('q')?.includes("name='RaKeepsake'")
          ? folders.map((id) => ({ id, name: 'RaKeepsake', mimeType: folder }))
          : [clip],
      })
    if (key === 'big') return Response.json(clip)
    return Response.json({ id: key, name: 'RaKeepsake', mimeType: folder })
  })
  const s = await drive(null)
  try {
    expect(await s.sync(() => {})).toEqual({ added: 0, missing: true })
    folders = ['rk1']
    expect((await s.sync(() => {})).added).toBe(1)
    expect(s.roots).toEqual(['rk1'])
    const [post] = (await page(s.db)).items
    const lease = await s.open(post.assets[0], new AbortController().signal)
    expect(lease.src).toBe('/media/big?v=5&size=3000000000&type=video%2Fmp4')
    await s.close(false)
    const again = await drive(null, undefined, undefined, { permissionId: 'sim_android' })
    expect(await again.db.count('posts')).toBe(1)
    expect((await again.open(post.assets[0], new AbortController().signal, true, 480)).src).toBe(
      '/thumb/big?v=5&w=480',
    )
    expect(await again.verify()).toBe(true)
    await again.close(true)
  } finally {
    if (!s.signal.aborted) await s.close(true)
  }
})

it('D08 · indeks Android menunggu verifikasi akun sebelum menerima perubahan', async () => {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('location', { origin: 'https://app.test' })
  const expired = vi.fn()
  window.addEventListener('rafeeds:expired', expired)
  let offline = true
  const fetch = vi.fn(async (url: string | URL) => {
    if (String(url).startsWith('/auth/connect'))
      return Response.json({ status: offline ? 'network' : 'ok', wide: true })
    if (url instanceof URL && url.pathname.endsWith('/about'))
      return Response.json({ user: { permissionId: 'sim_b' } })
    throw Error('Permintaan sebelum verifikasi akun selesai')
  })
  vi.stubGlobal('fetch', fetch)
  const s = await drive(null, undefined, undefined, { permissionId: 'sim_a' })
  try {
    await expect(s.sync(() => {})).rejects.toThrow('belum terhubung')
    expect(expired).not.toHaveBeenCalled()
    offline = false
    await expect(s.sync(() => {})).rejects.toThrow('Sambungkan lagi')
    expect(expired).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(await s.db.get('sync', 'complete')).toBeUndefined()
  } finally {
    await s.close(true)
  }
})

it('D04 · satu file baru atau terhapus tidak memindai ulang arsip, susunan yang terputus dipulihkan', async () => {
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('location', { origin: 'https://app.test' })
  const file = (id: string, who: string) => ({
    id,
    name: 'ig_post_' + who + '_sabtu_12-12-2026.jpg',
    version: '5',
    mimeType: 'image/jpeg',
    parents: ['rk'],
    capabilities: { canDownload: true },
    size: '8',
  })
  const root = { id: 'rk', name: 'RaKeepsake', mimeType: folder }
  let lists = 0,
    changes: object[] = [],
    manual: object[] = []
  vi.stubGlobal('fetch', async (url: URL) => {
    if (String(url).startsWith('/auth/connect')) return Response.json({ status: 'ok', wide: true })
    const key = url.pathname.split('/').pop()!
    if (key === 'about') return Response.json({ user: { permissionId: 'sim_delta' } })
    if (key === 'startPageToken') return Response.json({ startPageToken: 'start' })
    if (key === 'changes') return Response.json({ newStartPageToken: 'next', changes })
    if (key === 'files' && url.searchParams.get('q')?.includes("name='RaKeepsake'"))
      return Response.json({ files: [root] })
    if (key === 'files') {
      lists++
      return Response.json({ files: [file('a', 'kota'), file('b', 'senja'), ...manual] })
    }
    return Response.json(root)
  })
  const s = await drive(null)
  try {
    const names = async () => (await page(s.db)).items.map((p) => p.channel.handle).sort()
    expect((await s.sync(() => {})).added).toBe(2)
    expect(lists).toBe(1)
    const kept = (await page(s.db)).items.find((p) => p.channel.handle === 'senja')!.id
    changes = [
      { fileId: 'c', file: file('c', 'laut') },
      { fileId: 'a', removed: true },
    ]
    const update = await s.sync(() => {})
    expect(update).toMatchObject({ added: 1, changed: true, limited: false })
    expect(update.addedFeed).toEqual([(await page(s.db, { q: 'laut' })).items[0].id])
    expect(update.removed).toHaveLength(1)
    expect(await names()).toEqual(['laut', 'senja'])
    expect((await page(s.db)).items.some((p) => p.id === kept)).toBe(true)
    expect((await page(s.db, { q: 'kota' })).items).toEqual([])
    expect(await s.db.count('search')).toBe(2)
    expect(lists).toBe(1)
    changes = []
    const reads = vi.spyOn(IDBObjectStore.prototype, 'getAll')
    try {
      expect((await s.sync(() => {})).changed).toBe(false)
      expect(reads).not.toHaveBeenCalled()
    } finally {
      reads.mockRestore()
    }
    // Perubahan di luar sumber tidak boleh muncul di indeks yang dipakai bersama pemutar.
    changes = [{ fileId: 'lain', file: { ...file('lain', 'luar'), parents: ['luar'] } }]
    expect((await s.sync(() => {})).changed).toBe(false)
    expect(await s.db.get('nodes', 'lain')).toBeUndefined()
    changes = []
    // Izin yang diperluas membaca ulang folder sekali, karena file lama yang baru terbuka tidak tercatat berubah.
    manual = [file('m', 'manual')]
    s.wide = true
    expect((await s.sync(() => {})).added).toBe(2)
    expect(await names()).toEqual(['kota', 'manual', 'senja'])
    expect((await page(s.db)).items.some((p) => p.id === kept)).toBe(true)
    expect(lists).toBe(2)
    await s.sync(() => {})
    expect(lists).toBe(2)
    lists = 1
    await s.close(false)
    // Tertutup setelah pemindaian, sebelum postingan tersusun.
    const again = await drive(null, undefined, undefined, { permissionId: 'sim_delta' })
    await again.db.clear('posts')
    await again.db.delete('sync', 'built')
    expect((await again.sync(() => {})).added).toBe(3)
    expect(lists).toBe(1)
    await again.close(true)
  } finally {
    if (!s.signal.aborted) await s.close(true)
  }
})
