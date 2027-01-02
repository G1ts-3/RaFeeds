import { matroska, type Asset, type Scope } from '../domain/model'
import {
  assembleSoftly,
  folder,
  isMkv,
  mediaVersion,
  validId,
  readable,
  youtubeName,
  type FileRow,
  type NodeRow,
  type RouteMap,
} from '../domain/importer'
import { allNodes, closeDB, database, replacePosts, type Source } from './db'
import { androidApp, connectAndroid } from './android'
import { ApiError, scan, type Reader } from '../sync/scan'
import { boundedBytes, byteCount, maxMedia, sniff, validateRange } from '../media/limits'
import { remuxed, wrapped } from '../media/stream'
export const permission = 'https://www.googleapis.com/auth/drive.file'
const fields =
  'id,name,parents,driveId,trashed,mimeType,size,modifiedTime,createdTime,version,capabilities(canDownload),imageMediaMetadata(width,height),videoMediaMetadata(width,height,durationMillis)'
function checked(id: string) {
  if (!validId.test(id)) throw Error('Identitas file tidak valid.')
  return id
}
function broadcast() {
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('rafeeds-session')
    channel.postMessage('lock')
    channel.close()
  }
}
/** Token null berarti aplikasi Android: permintaan lewat proxy native yang memasang otorisasi sendiri. */
export function apiClient(token: string | null, signal: AbortSignal, expires: number) {
  async function request(path: string, query: Record<string, string>, extra?: AbortSignal, range?: string) {
    const combined = extra ? AbortSignal.any([extra, signal]) : signal
    for (let n = 0; ; n++) {
      combined.throwIfAborted()
      if (Date.now() >= expires) {
        window.dispatchEvent(new Event('rafeeds:expired'))
        throw new ApiError(401, 'Sesi habis.')
      }
      const url = new URL(
        (token === null ? location.origin : 'https://www.googleapis.com') + '/drive/v3/' + path,
      )
      url.search = new URLSearchParams(query).toString()
      const response = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.any([combined, AbortSignal.timeout(30000)]),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        headers: {
          ...(token === null ? {} : { Authorization: 'Bearer ' + token }),
          ...(range ? { Range: range } : {}),
        },
      }).catch(() => {
        combined.throwIfAborted()
        throw Error('Drive tidak terjangkau. Periksa koneksi dan konfigurasi akses.')
      })
      if (response.ok) return response
      const s = response.status
      if (s === 401) window.dispatchEvent(new Event('rafeeds:expired'))
      const limited = s === 403 && /rateLimitExceeded|userRateLimitExceeded/.test(await response.text())
      if (n < 4 && (s === 429 || s >= 500 || limited)) {
        const retry = response.headers.get('retry-after')
        const delay = retry
          ? Number(retry) * 1000 || Date.parse(retry) - Date.now()
          : 500 * 2 ** n + Math.random() * 300
        await new Promise<void>((resolve, reject) => {
          combined.throwIfAborted()
          const stop = () => {
            clearTimeout(timer)
            reject(combined.reason)
          }
          const timer = setTimeout(
            () => {
              combined.removeEventListener('abort', stop)
              resolve()
            },
            Math.max(0, delay),
          )
          combined.addEventListener('abort', stop, { once: true })
        })
        continue
      }
      throw new ApiError(
        s,
        s === 401
          ? 'Sambungkan lagi untuk melanjutkan.'
          : s === 403
            ? 'Akses file terbatas. Tinjau sumber.'
            : s === 404
              ? 'File ini sudah tidak tersedia di sumber aktif.'
              : s === 429
                ? 'Batas permintaan tercapai. Coba lagi nanti.'
                : 'Drive belum bisa merespons. Coba lagi.',
      )
    }
  }
  const json = async (path: string, query: Record<string, string>) => (await request(path, query)).json()
  const api: Reader = {
    start: async () => {
      const r = await json('changes/startPageToken', { fields: 'startPageToken' })
      if (!r.startPageToken) throw Error('Penanda Drive tidak tersedia.')
      return r.startPageToken
    },
    list: (parent, pageToken) =>
      json('files', {
        q: (parent ? "'" + checked(parent) + "' in parents and " : '') + 'trashed=false',
        spaces: 'drive',
        pageSize: '1000',
        fields: 'nextPageToken,incompleteSearch,files(' + fields + ')',
        ...(pageToken ? { pageToken } : {}),
      }),
    file: (id) => json('files/' + checked(id), { fields }),
    changes: (pageToken) =>
      json('changes', {
        pageToken,
        spaces: 'drive',
        pageSize: '1000',
        includeRemoved: 'true',
        fields: 'nextPageToken,newStartPageToken,changes(fileId,removed,file(' + fields + '))',
      }),
    metadata: async (f) => {
      const size = byteCount(f.size)
      if (!size || size > 262144) return ''
      const r = await request('files/' + checked(f.id), { alt: 'media' })
      if (r.status !== 200 || r.headers.get('content-type')?.split(';')[0] !== 'application/json') {
        await r.body?.cancel()
        return ''
      }
      return new TextDecoder('utf-8', { fatal: true }).decode(await boundedBytes(r, size))
    },
  }
  return {
    request,
    api,
    about: async () =>
      (await json('about', { fields: 'user(permissionId,displayName,emailAddress,photoLink)' })).user as
        Account | undefined,
  }
}
export interface Drive extends Source {
  api: Reader
  roots: string[]
  review: string[]
  /** Android: izin baca mencakup semua file. Undefined berarti belum diketahui. */
  wide?: boolean
  select: (ids: string[]) => Promise<void>
  discover: (abort?: AbortSignal) => Promise<string[]>
  pick: () => Promise<string[]>
  probe: (a: Asset, signal: AbortSignal) => Promise<void>
  /** Memastikan akun yang aktif masih sama dengan indeks yang sedang tampil. */
  verify: () => Promise<boolean>
}
export type Account = {
  permissionId?: string
  displayName?: string
  emailAddress?: string
  photoLink?: string
}
/** Dinaikkan saat aturan penyusunan berubah, supaya indeks lama disusun ulang tanpa memindai Drive. */
const indexVersion = 11
export async function drive(
  token: string | null,
  seconds = Infinity,
  picker: (token: string) => Promise<string[]> = async () => [],
  cached?: Account,
): Promise<Drive> {
  const controller = new AbortController(),
    signal = controller.signal
  const expires = Date.now() + seconds * 1000
  const client = apiClient(token, signal, expires)
  const { api, request, about } = client
  const user = cached ?? (await about())
  if (!user?.permissionId || !validId.test(user.permissionId))
    throw Error('Identitas Google tidak dapat diverifikasi.')
  const scope: Scope = {
    accountKey: 'google:' + user.permissionId,
    space: 'creator',
    sourceKey: 'selected',
    epoch: Date.now(),
  }
  if (token !== null) broadcast()
  const db = await database(scope)
  const expiry = Number.isFinite(seconds)
    ? setTimeout(() => window.dispatchEvent(new Event('rafeeds:expired')), Math.max(0, seconds - 15) * 1000)
    : undefined
  const urls = new Set<string>()
  let budget = 0,
    active = new Map<string, NodeRow>(),
    activeCursor: string | undefined,
    revision = 0,
    located = false,
    pending = false,
    verifyCached = !!cached && token === null
  async function authorize(id: string, version?: string) {
    signal.throwIfAborted()
    const row = active.get(id) ?? (pending ? ((await db.get('nodes', id)) as NodeRow | undefined) : undefined)
    if (!row || !row.roots.some((r) => src.roots.includes(r)) || row.mimeType === folder || !readable(row))
      throw Error('Akses file tidak tersedia.')
    const f = await api.file(id)
    // Re-check ancestry before reading content, even if a folder was moved after the scan.
    let current = f
    const visited = new Set<string>()
    while (!src.roots.includes(current.id)) {
      const parent = current.parents?.find((p) => active.get(p)?.mimeType === folder)
      if (!parent || visited.has(parent) || visited.size >= 64)
        throw Error('Tidak bisa memverifikasi sumber.')
      visited.add(parent)
      current = await api.file(parent)
      if (current.id !== parent || current.trashed || current.driveId || current.mimeType !== folder)
        throw Error('Sumber tidak tersedia.')
    }
    if (
      f.id !== id ||
      !readable(f) ||
      f.mimeType !== row.mimeType ||
      f.version !== row.version ||
      (version && version !== (f.version ?? f.modifiedTime)) ||
      (!src.roots.includes(id) && !f.parents?.some((p) => row.parents?.includes(p)))
    )
      throw Error('Akses atau versi berubah. Sinkronkan arsip.')
    return f
  }
  /** Folder RaKeepsake milik akun menjadi sumber tanpa pemilihan manual. */
  async function locate(task: AbortSignal) {
    if (located) return
    try {
      const found = await src.discover(task)
      task.throwIfAborted()
      if (!found.length) return
      if (JSON.stringify([...found].sort()) !== JSON.stringify([...src.roots].sort())) await src.select(found)
      located = true
    } catch (e) {
      if (task.aborted || !src.roots.length) throw e
    }
  }
  async function sync(progress: (n: number) => void, rebuild = false, task: AbortSignal) {
    const reader = task === signal ? client : apiClient(token, task, expires)
    // Indeks lokal boleh tampil segera, tetapi perubahan baru harus berasal dari akun yang sama.
    if (verifyCached) {
      const result = await connectAndroid('silent', task)
      if (
        ['consent', 'cancelled', 'unregistered'].includes(result.status) ||
        (result.status === 'ok' && (await reader.about())?.permissionId !== user?.permissionId)
      ) {
        task.throwIfAborted()
        window.dispatchEvent(new Event('rafeeds:expired'))
        throw Error('Sambungkan lagi untuk melanjutkan.')
      }
      if (result.status !== 'ok') throw Error('Drive belum terhubung. Coba lagi nanti.')
      src.wide = result.wide
      verifyCached = false
    }
    // Catatan perubahan Drive tidak menyebut file lama yang baru boleh dibaca, jadi semuanya dibaca ulang.
    const wide = src.wide,
      shifted = wide !== undefined && wide !== !!(await db.get('sync', 'wide'))
    if (shifted) {
      located = false
      rebuild = true
    }
    const stale = (await db.get('sync', 'media')) !== mediaVersion
    // File yang dulu dilewati karena tipenya tidak tercatat, jadi foldernya dibaca ulang sekali.
    if (stale && (await db.get('sync', 'complete'))) rebuild = true
    const before = revision
    await locate(task)
    const current = revision
    if (!src.roots.length) return { added: 0, missing: true }
    const result = await scan(db, reader.api, src.roots, task, progress, rebuild, {
      cursor: activeCursor,
      rows: active,
    })
    signal.throwIfAborted()
    if (current !== revision) throw Error('Pilihan sumber berubah.')
    if (shifted) await db.put('sync', wide, 'wide')
    if (stale) await db.put('sync', mediaVersion, 'media')
    // Folder yang hilang atau dibuat ulang dicari lagi pada sinkronisasi berikutnya.
    if (result.limited) located = false
    if (result.unchanged && (await db.get('sync', 'built')) === indexVersion) {
      // Hanya pemulihan awal atau perubahan indeks dari sesi lain yang memerlukan salinan baru.
      if (!result.reused) active = new Map(result.nodes.map((n) => [n.id, n]))
      const changed = !pending && !result.reused
      pending = false
      activeCursor = result.cursor
      return { added: 0, review: src.review.length, changed, limited: result.limited }
    }
    const changes = await index(result.nodes, result.cursor, current)
    pending = false
    return { ...changes, replaced: before !== current, review: src.review.length, limited: result.limited }
  }
  async function index(nodes: NodeRow[], cursor: string, current: number) {
    const routes = new Map((await db.get('sync', 'routes')) as RouteMap | undefined)
    // Bila penyusunan terputus, baca ulang indeks yang sudah ditulis scan pada percobaan berikutnya.
    activeCursor = undefined
    const { posts, aliases, review } = await assembleSoftly(nodes, routes)
    signal.throwIfAborted()
    if (current !== revision) throw Error('Pilihan sumber berubah.')
    await db.put('sync', routes, 'routes')
    const changes = await replacePosts(db, posts, aliases)
    await db.put('sync', indexVersion, 'built')
    active = new Map(nodes.map((n) => [n.id, n]))
    activeCursor = cursor
    src.review = review.map((id) => active.get(id)?.name ?? 'Berkas tak dikenal')
    await db.put('sync', src.review, 'review')
    return changes
  }
  async function surfaceFile(a: Asset, task: AbortSignal, preview: boolean) {
    task.throwIfAborted()
    if (pending && (await about())?.permissionId !== user?.permissionId)
      throw Error('Periksa kembali akun Drive.')
    const row = await authorize(a.id, a.version)
    task.throwIfAborted()
    const size = byteCount(row.size)
    const type = isMkv(row) ? 'mkv' : preview && row.mimeType === 'video/mp4' ? 'mp4' : ''
    if (!type || !size) throw Error('Video tidak tersedia.')
    return { id: checked(row.id), size: String(size), type }
  }
  const src: Drive = {
    db,
    signal,
    scope,
    api,
    roots: ((await db.get('sync', 'roots')) as string[]) ?? [],
    review: [],
    name: user.emailAddress || user.displayName || 'Akun Google',
    pick: async () => (token === null ? [] : picker(token)),
    discover: async (abort) => {
      signal.throwIfAborted()
      const found: FileRow[] = []
      let pageToken: string | undefined
      for (let i = 0; i < 5; i++) {
        const res = (await (
          await request(
            'files',
            {
              // Folder bernama sama yang dibagikan orang lain bukan sumber.
              q: "name='RaKeepsake' and mimeType='" + folder + "' and 'me' in owners and trashed=false",
              spaces: 'drive',
              pageSize: '100',
              fields: 'nextPageToken,files(' + fields + ')',
              ...(pageToken ? { pageToken } : {}),
            },
            abort,
          )
        ).json()) as { files?: FileRow[]; nextPageToken?: string }
        for (const f of res.files ?? []) if (!f.driveId && !f.trashed && f.mimeType === folder) found.push(f)
        const rk = found.filter((f) => f.name.trim().toLowerCase() === 'rakeepsake')
        if (rk.length) return rk.map((f) => f.id)
        if (!res.nextPageToken) break
        pageToken = res.nextPageToken
      }
      return []
    },
    select: async (ids) => {
      signal.throwIfAborted()
      located = true
      revision++
      pending = false
      active.clear()
      activeCursor = undefined
      src.review = []
      src.roots = [...new Set(ids.map(checked))]
      for (const url of urls) URL.revokeObjectURL(url)
      urls.clear()
      await db.put('sync', src.roots, 'roots')
      await replacePosts(db, [])
    },
    sync: async (progress, rebuild, abort) => {
      const task = abort ? AbortSignal.any([signal, abort]) : signal
      const run = () => sync(progress, rebuild, task)
      return navigator.locks ? navigator.locks.request('rafeeds-index', { signal: task }, run) : run()
    },
    mkvSurface:
      token === null && androidApp
        ? async (a, bounds, abort) => {
            const task = AbortSignal.any([signal, abort])
            const file = await surfaceFile(a, task, bounds.get('peek') === '1')
            const path = '/mkv-surface/' + crypto.randomUUID() + '?'
            task.addEventListener(
              'abort',
              () => {
                void fetch(path + 'stop=1', { cache: 'no-store' }).catch(() => {})
              },
              { once: true },
            )
            const r = await fetch(path + new URLSearchParams(file) + '&' + bounds, {
              signal: task,
              cache: 'no-store',
            })
            if (!r.ok) throw Error('Video MKV tidak bisa dibuka.')
            const send = (query: string) => {
              if (!task.aborted) void fetch(path + query, { signal: task, cache: 'no-store' }).catch(() => {})
            }
            return {
              place: (next) => send(next.toString()),
              seek: (seconds) => send('seek=' + Math.round(seconds * 1000)),
              state: async () => {
                const res = await fetch(path + 'state=1', { signal: task, cache: 'no-store' })
                return res.ok ? (await res.json()).state : undefined
              },
            }
          }
        : undefined,
    open: async (a, abort, preview, width = 1080) => {
      if (!preview && a.mime === matroska) throw Error('Buka di Drive untuk memutar MKV.')
      if (token === null) {
        // Drive memeriksa izin pada setiap permintaan. Struktur folder diperiksa ulang saat sinkronisasi.
        abort.throwIfAborted()
        signal.throwIfAborted()
        const key = preview && a.preview ? a.preview : a.id,
          row = pending ? ((await db.get('nodes', key)) as NodeRow | undefined) : active.get(key)
        if (!row || !readable(row) || !row.roots.some((r) => src.roots.includes(r)))
          throw Error('Akses file tidak tersedia.')
        const v = row.version ?? row.modifiedTime ?? ''
        if (preview || row.mimeType.startsWith('image/'))
          return {
            src: '/thumb/' + checked(key) + '?' + new URLSearchParams({ v, w: String(width) }),
            dispose: () => {},
          }
        const size = byteCount(row.size)
        if (!size) throw Error('Ukuran video tidak diketahui.')
        const query = new URLSearchParams({ v, size: String(size), type: row.mimeType }),
          url = '/media/' + checked(key) + '?' + query,
          part = (from: number, length: number) => url + '&from=' + from + '&length=' + length
        if (wrapped(row.mimeType)) return remuxed(part, size, a.duration)
        if (androidApp && a.longForm && row.mimeType === 'video/mp4' && size >= 2 ** 31) {
          const { largeMp4 } = await import('../media/largeMp4')
          return largeMp4(part, size, AbortSignal.any([signal, abort]), () => {
            const current = active.get(key)
            return (
              pending ||
              (!!current && readable(current) && (current.version ?? current.modifiedTime ?? '') === v)
            )
          })
        }
        return { src: url, dispose: () => {} }
      }
      const id = preview && a.preview ? a.preview : a.id
      const f = await authorize(id, id === a.id ? a.version : undefined),
        size = byteCount(f.size)
      abort.throwIfAborted()
      if (wrapped(f.mimeType))
        throw Error('Format ini diputar di aplikasi Android. Di sini, buka lewat Drive.')
      if (preview && !f.mimeType.startsWith('image/')) throw Error('Pratinjau tidak tersedia.')
      if (preview && size && size > 2 * 1024 * 1024) throw Error('Ketuk untuk memuat foto asli.')
      if (!size || size > maxMedia)
        throw Error('Media besar atau tanpa informasi ukuran perlu dibuka di Drive.')
      const dims = f.imageMediaMetadata
      if (
        f.mimeType.startsWith('image/') &&
        (!dims || !dims.width || !dims.height || dims.width * dims.height > 24000000)
      )
        throw Error('Dimensi foto di luar batas pratinjau.')
      if (budget + size > 100 * 1024 * 1024) throw Error('Memori pratinjau penuh. Tutup media lain.')
      budget += size
      try {
        const response = await request('files/' + checked(id), { alt: 'media' }, abort)
        if (response.status !== 200 || response.headers.get('content-type')?.split(';')[0] !== f.mimeType) {
          await response.body?.cancel()
          throw Error('Tipe media tidak sesuai.')
        }
        const bytes = await boundedBytes(response, size)
        abort.throwIfAborted()
        signal.throwIfAborted()
        if (!sniff(bytes, f.mimeType) || !active.has(id) || active.get(id)?.version !== f.version)
          throw Error('Format atau akses media berubah.')
        const url = URL.createObjectURL(new Blob([bytes], { type: f.mimeType }))
        urls.add(url)
        return {
          src: url,
          dispose: () => {
            budget -= size
            urls.delete(url)
            URL.revokeObjectURL(url)
          },
        }
      } catch (e) {
        budget -= size
        throw e
      }
    },
    photo:
      token === null
        ? '/me'
        : user.photoLink?.startsWith('https://lh3.googleusercontent.com/')
          ? user.photoLink
          : undefined,
    direct: token === null,
    fileName: async (a) =>
      (active.get(a.id) ?? ((await db.get('nodes', a.id)) as NodeRow | undefined))?.name ?? 'rafeeds',
    prefetch: (a, fresh) => {
      if (token !== null || a.longForm || a.mime === matroska || !byteCount(a.size)) return
      const query = new URLSearchParams({ v: a.version, size: a.size!, fresh: fresh ? '1' : '0' })
      void fetch('/prefetch/' + checked(a.id) + '?' + query, { signal }).catch(() => {})
      new Image().src = '/thumb/' + checked(a.id) + '?' + new URLSearchParams({ v: a.version, w: '480' })
    },
    verify: async () => (await about())?.permissionId === user.permissionId,
    probe: async (a, abort) => {
      const f = await authorize(a.id, a.version),
        size = byteCount(f.size)
      if (!size || size < 4) throw Error('Ukuran file tidak diketahui.')
      for (const start of [0, Math.floor(size / 2), size - 2]) {
        const header = 'bytes=' + start + '-' + (start + 1)
        const r = await request('files/' + checked(f.id), { alt: 'media' }, abort, header)
        if (!validateRange(r, header, size, f.mimeType)) {
          await r.body?.cancel()
          throw Error('Respons Range atau header CORS tidak sesuai.')
        }
        await boundedBytes(r, 2)
      }
    },
    close: async (erase) => {
      clearTimeout(expiry)
      controller.abort()
      active.clear()
      for (const url of urls) URL.revokeObjectURL(url)
      if (erase) broadcast()
      await closeDB(db, erase)
    },
  }
  // Di Android indeks privat bisa ditampilkan selama pemeriksaan akun pada sinkronisasi pertama.
  if (cached) {
    pending = true
    src.review = ((await db.get('sync', 'review')) as string[]) ?? []
    // Perbaiki nama yang telanjur tersimpan sebelum tampilan pertama, juga saat offline.
    const built = await db.get('sync', 'built')
    if ((built === 8 || built === 9) && src.roots.length) {
      const saved = (await db.get('sync', 'complete')) as { fingerprint: string; cursor: string } | undefined
      const affected = (await db.getAll('channels')).some(
        (c) =>
          (c.platform === 'youtube' || (c.platform === 'lain' && c.guess)) &&
          (youtubeName(c.handle) !== c.handle || youtubeName(c.name) !== c.name),
      )
      if (affected && saved?.cursor && saved.fingerprint === JSON.stringify([...src.roots].sort())) {
        const nodes = (await allNodes(db)) as NodeRow[]
        if (nodes.length) await index(nodes, saved.cursor, revision)
      }
    }
  } else await replacePosts(db, [])
  return src
}
