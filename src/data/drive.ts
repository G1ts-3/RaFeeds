import { type Asset, type Scope, mergeMarks, type Marks } from '../domain/model'
import { assemble, folder, validId, readable, type FileRow, type NodeRow, type RouteMap } from '../domain/importer'
import { closeDB, database, getMarks, replacePosts, type Source } from './db'
import { ApiError, scan, type Reader } from '../sync/scan'
import { boundedBytes, byteCount, maxMedia, sniff, validateRange } from '../media/limits'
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
export function apiClient(token: string, signal: AbortSignal, expires: number) {
  async function request(path: string, query: Record<string, string>, extra?: AbortSignal, range?: string) {
    const combined = extra ? AbortSignal.any([extra, signal]) : signal
    for (let n = 0; ; n++) {
      combined.throwIfAborted()
      if (Date.now() >= expires) {
        window.dispatchEvent(new Event('rafeeds:expired'))
        throw new ApiError(401, 'Sesi habis.')
      }
      const url = new URL('https://www.googleapis.com/drive/v3/' + path)
      url.search = new URLSearchParams(query).toString()
      const response = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.any([combined, AbortSignal.timeout(30000)]),
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        headers: { Authorization: 'Bearer ' + token, ...(range ? { Range: range } : {}) },
      }).catch(() => {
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
        await new Promise((res) => setTimeout(res, Math.max(0, delay)))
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
        pageSize: '100',
        fields: 'nextPageToken,incompleteSearch,files(' + fields + ')',
        ...(pageToken ? { pageToken } : {}),
      }),
    file: (id) => json('files/' + checked(id), { fields }),
    changes: (pageToken) =>
      json('changes', {
        pageToken,
        spaces: 'drive',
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
      (await json('about', { fields: 'user(permissionId,displayName,emailAddress)' })).user as {
        permissionId?: string
        displayName?: string
        emailAddress?: string
      },
  }
}
export interface Drive extends Source {
  api: Reader
  roots: string[]
  review: string[]
  select: (ids: string[]) => Promise<void>
  discover: () => Promise<string[]>
  pick: () => Promise<string[]>
  probe: (a: Asset, signal: AbortSignal) => Promise<void>
}
export async function drive(
  token: string,
  seconds: number,
  picker: (token: string) => Promise<string[]>,
): Promise<Drive> {
  const controller = new AbortController(),
    signal = controller.signal
  const { api, request, about } = apiClient(token, signal, Date.now() + seconds * 1000)
  const user = await about()
  if (!user?.permissionId || !validId.test(user.permissionId))
    throw Error('Identitas Google tidak dapat diverifikasi.')
  const scope: Scope = {
    accountKey: 'google:' + user.permissionId,
    space: 'creator',
    sourceKey: 'selected',
    epoch: Date.now(),
  }
  broadcast()
  const db = await database(scope)
  const expiry = setTimeout(
    () => window.dispatchEvent(new Event('rafeeds:expired')),
    Math.max(0, seconds - 15) * 1000,
  )
  const urls = new Set<string>()
  let budget = 0,
    active = new Map<string, NodeRow>(),
    revision = 0
  async function authorize(id: string, version?: string) {
    signal.throwIfAborted()
    const row = active.get(id)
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
  async function sync(progress: (n: number) => void, rebuild = false) {
    const current = revision
    if (!src.roots.length) return { added: 0 }
    const result = await scan(db, api, src.roots, signal, progress, rebuild)
    if (result.unchanged && active.size) return { added: 0, review: src.review.length }
    signal.throwIfAborted()
    if (current !== revision) throw Error('Pilihan sumber berubah.')
    const routes = new Map((await db.get('sync', 'routes')) as RouteMap | undefined)
    const { posts, aliases, review } = assemble(result.nodes, routes)
    const old = new Set(await db.getAllKeys('posts'))
    const marks = await getMarks(db),
      migrated: Marks = {}
    for (const [from, to] of Object.entries(aliases))
      if (marks[from]) migrated[to] = mergeMarks([migrated[to] ?? marks[to] ?? {}, marks[from]])
    signal.throwIfAborted()
    await db.put('sync', routes, 'routes')
    await replacePosts(db, posts, aliases, migrated)
    active = new Map(result.nodes.map((n) => [n.id, n]))
    src.review = review.map((id) => active.get(id)?.name ?? 'Berkas tak dikenal')
    const added = posts.filter((p) => !old.has(p.id)).length
    for (const p of posts) old.delete(p.id)
    return { added, review: review.length, limited: result.limited || !!old.size || !posts.length }
  }
  const src: Drive = {
    db,
    signal,
    scope,
    api,
    roots: ((await db.get('sync', 'roots')) as string[]) ?? [],
    review: [],
    name: user.emailAddress || user.displayName || 'Akun Google',
    pick: () => picker(token),
    discover: async () => {
      signal.throwIfAborted()
      const found: FileRow[] = []
      let pageToken: string | undefined
      for (let i = 0; i < 5; i++) {
        const res = (await (
          await request('files', {
            q: "mimeType='" + folder + "' and trashed=false",
            spaces: 'drive',
            pageSize: '100',
            fields: 'nextPageToken,files(' + fields + ')',
            ...(pageToken ? { pageToken } : {}),
          })
        ).json()) as { files?: FileRow[]; nextPageToken?: string }
        for (const f of res.files ?? [])
          if (!f.driveId && !f.trashed && f.mimeType === folder) found.push(f)
        const rk = found.filter((f) => f.name.trim().toLowerCase() === 'rakeepsake')
        if (rk.length) return rk.map((f) => f.id)
        if (!res.nextPageToken) break
        pageToken = res.nextPageToken
      }
      return []
    },
    select: async (ids) => {
      signal.throwIfAborted()
      revision++
      active.clear()
      src.review = []
      src.roots = [...new Set(ids.map(checked))]
      for (const url of urls) URL.revokeObjectURL(url)
      urls.clear()
      await db.put('sync', src.roots, 'roots')
      await replacePosts(db, [])
    },
    sync: async (progress, rebuild) =>
      navigator.locks
        ? navigator.locks.request('rafeeds-index', { signal }, () => sync(progress, rebuild))
        : sync(progress, rebuild),
    open: async (a, abort, preview) => {
      const id = preview && a.preview ? a.preview : a.id
      const f = await authorize(id, id === a.id ? a.version : undefined),
        size = byteCount(f.size)
      abort.throwIfAborted()
      if (preview && f.mimeType.startsWith('video/')) throw Error('Pratinjau tidak tersedia.')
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
  // Never restore previously indexed media until identity and source access are verified again.
  await replacePosts(db, [])
  return src
}
