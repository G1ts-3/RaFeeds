import { z } from 'zod'
import { type Channel, type Kind, type Platform, type Asset, type Post } from './model'
export const folder = 'application/vnd.google-apps.folder'
export const validId = /^[a-zA-Z0-9_-]{1,256}$/
export const media = /^(image\/(jpeg|png|webp|avif|heic|gif)|video\/(mp4|webm|quicktime))$/
export const isSidecar = (name: string) => /^rk-post-[a-zA-Z0-9_-]+\.v1\.json$/.test(name)
const platforms = { tt: 'tiktok', ig: 'instagram', tw: 'x', sr: 'showroom', idn: 'idn' } as const
const kinds = { post: 'post', story: 'story', live: 'live', reel: 'short' } as const
const maxAvatarBytes = 8 * 1024 * 1024
const preferredAvatarBytes = 2 * 1024 * 1024
const maxAvatarPixels = 24_000_000

function validDate(y: string, m: string, d: string) {
  const date = y + '-' + m + '-' + d,
    dt = new Date(date + 'T00:00:00Z')
  if (!Number.isFinite(+dt) || dt.toISOString().slice(0, 10) !== date) return
  return { date, dt }
}

/**
 * RaKeepsake: `{plat}_{tipe}_{handle}_{hari}_{dd-mm-yyyy}[_{slide}][_{caption}][_{nomor salinan}].{ext}`.
 * Caption tidak pernah memuat garis bawah, dan sudah dipotong oleh RaKeepsake.
 */
export function legacy(name: string) {
  const m =
    /^(tt|tw|ig|sr|idn)_(post|story|live|reel)_([\p{L}\p{N}_.-]{1,128})_([a-z]+)_(\d{2})-(\d{2})-(\d{4})(?:_(\d{1,3}))?(?:_([^_]{1,200}))?(?:_(?:\d{2,4}|\d{13}))?\.(jpe?g|avif|heic|gif|webp|png|mp4|webm|mov)$/iu.exec(
      name,
    )
  if (m) {
    const [, , type, handle, weekday, d, month, y, slot, tail = ''] = m
    const parsed = validDate(y, month, d)
    if (
      !parsed ||
      ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'][parsed.dt.getUTCDay()] !==
        weekday.toLowerCase()
    )
      return
    // `_02 (1)` dan `_02 (1) (1)` adalah salinan buatan pengelola file, bukan caption.
    if (/^\d{1,3}(?: \(\d+\))+$/.test(tail)) return
    return {
      date: parsed.date,
      handle,
      platform: platforms[m[1].toLowerCase() as keyof typeof platforms],
      kind: kinds[type.toLowerCase() as keyof typeof kinds],
      slide: slot ? Number(slot) : undefined,
      // `_02_02` berarti slide 2 dengan nomor salinan 2. Angka 13 digit adalah cap waktu.
      caption: (slot && /^\d{2}$/.test(tail)) || /^\d{13}$/.test(tail) ? '' : tail.trim(),
    }
  }
  const live =
    /^([\p{L}\p{N}_.-]{1,128})_(IDN|SR)_[a-z0-9_-]*_(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})\.(mp4|webm|mov)$/iu.exec(
      name,
    )
  if (!live) return
  const [, handle, plat, y, month, d, hh, mm, ss] = live
  const parsed = validDate(y, month, d)
  if (!parsed || Number(hh) > 23 || Number(mm) > 59 || Number(ss) > 59) return
  return {
    date: parsed.date,
    handle,
    platform: (plat.toLowerCase() === 'idn' ? 'idn' : 'showroom') as Platform,
    kind: 'live' as Kind,
    caption: '',
    exactTime: `${parsed.date}T${hh}:${mm}:${ss}`,
  }
}

function explicitAvatarHandle(name: string) {
  const m = /^(?:avatar|pp)_([\p{L}\p{N}_.-]{1,128})\.(jpe?g|avif|heic|gif|webp|png)$/iu.exec(name)
  return m?.[1]
}
const id = z.string().regex(validId),
  short = z.string().min(1).max(256)
const schema = z.strictObject({
  schemaVersion: z.literal(1),
  platform: z.enum(['instagram', 'x', 'tiktok', 'showroom', 'idn']),
  kind: z.enum(['post', 'short', 'story', 'live']),
  sourcePostId: short,
  creator: z.strictObject({
    id: short.optional(),
    handle: z.string().min(1).max(128),
    name: short.optional(),
  }),
  caption: z.string().max(16000).optional(),
  publishedAt: z.iso.datetime({ offset: true }).optional(),
  savedAt: z.iso.datetime({ offset: true }),
  assets: z
    .array(
      z.strictObject({
        fileId: id,
        index: z.number().int().min(0).max(99),
        mimeType: z.string().regex(media),
        previewFileId: id.optional(),
        durationMs: z.number().int().min(1).max(864000000).optional(),
      }),
    )
    .min(1)
    .max(100),
})
export type Metadata = z.infer<typeof schema>
export function parseMetadata(raw: string) {
  if (new TextEncoder().encode(raw).length > 262144) return
  try {
    const result = schema.safeParse(JSON.parse(raw))
    if (!result.success) return
    const doc = result.data,
      assets = doc.assets.sort((a, b) => a.index - b.index)
    const ids = new Set(assets.map((a) => a.fileId))
    if (
      ids.size !== assets.length ||
      assets.some((a, i) => a.index !== i || (a.previewFileId && ids.has(a.previewFileId)))
    )
      return
    return doc
  } catch {
    return
  }
}
export type FileRow = {
  id: string
  name: string
  mimeType: string
  parents?: string[]
  createdTime?: string
  modifiedTime?: string
  trashed?: boolean
  size?: string
  version?: string
  capabilities?: { canDownload?: boolean }
  videoMediaMetadata?: { width: number; height: number; durationMillis: string }
  imageMediaMetadata?: { width: number; height: number }
  driveId?: string
}
export type NodeRow = FileRow & { roots: string[]; metadata?: Metadata }
export function extensionOk(f: FileRow) {
  const ext = f.name.toLowerCase().split('.').pop()!
  return (ext === 'jpg' ? 'jpeg' : ext === 'mov' ? 'quicktime' : ext) === f.mimeType.split('/')[1]
}
export const readable = (f: FileRow) =>
  validId.test(f.id) && !f.trashed && !f.driveId && f.capabilities?.canDownload === true
export function toAsset(row: NodeRow, preview?: string): Asset {
  const info = row.videoMediaMetadata ?? row.imageMediaMetadata
  return {
    id: row.id,
    mime: row.mimeType,
    width: info?.width,
    height: info?.height,
    version: row.version ?? row.modifiedTime ?? '',
    size: row.size,
    duration: Number(row.videoMediaMetadata?.durationMillis) / 1000 || undefined,
    preview,
    link: 'https://drive.google.com/file/d/' + row.id + '/view',
  }
}
export type RouteMap = Map<string, string>
export function assemble(nodes: NodeRow[], routes?: RouteMap) {
  const steps = assembling(nodes, routes)
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}
/** Hasil sama dengan `assemble`, tetapi memberi giliran ke layar agar gulir tidak tersendat. */
export async function assembleSoftly(nodes: NodeRow[], routes?: RouteMap) {
  const steps = assembling(nodes, routes)
  let since = performance.now()
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
    if (performance.now() - since < 6) continue
    await new Promise((done) => setTimeout(done))
    since = performance.now()
  }
}
function* assembling(nodes: NodeRow[], routes: RouteMap = new Map()) {
  const resolve = (...keys: string[]) => {
    const key = JSON.stringify(keys)
    if (!routes.has(key)) routes.set(key, crypto.randomUUID())
    return routes.get(key)!
  }
  const files = new Map<string, NodeRow>()
  for (const f of nodes) {
    yield
    if (readable(f) && media.test(f.mimeType) && extensionOk(f)) files.set(f.id, f)
  }
  const claimed = new Set<string>(),
    review = new Set<string>(),
    posts: Post[] = [],
    aliases: Record<string, string> = {}
  function channel(
    platform: Platform,
    handle: string,
    root: string,
    name = handle,
    stable?: string,
  ): Channel {
    return {
      id: stable ? resolve('canonical', platform, stable) : resolve('channel', root, platform, handle),
      platform,
      handle,
      name,
      count: 0,
      types: [],
    }
  }
  const candidates = new Map<string, NodeRow>()
  for (const f of nodes) {
    yield
    if (!isSidecar(f.name)) continue
    const d = f.metadata
    if (!d || !readable(f)) {
      review.add(f.id)
      continue
    }
    const c = channel(d.platform, d.creator.handle, f.roots[0], d.creator.name, d.creator.id)
    const key = resolve('post', c.id, d.sourcePostId)
    const prior = candidates.get(key)
    if (!prior || (prior.modifiedTime ?? '') < (f.modifiedTime ?? '')) candidates.set(key, f)
  }
  const owners = new Map<string, number>()
  for (const { metadata } of candidates.values())
    for (const a of metadata!.assets) owners.set(a.fileId, (owners.get(a.fileId) ?? 0) + 1)
  for (const [postId, f] of candidates) {
    yield
    const d = f.metadata!
    const same = (file: NodeRow) =>
      file.roots.some((r) => f.roots.includes(r)) && !!file.parents?.some((par) => f.parents?.includes(par))
    const assets: Asset[] = [],
      previews: string[] = []
    let invalid = false
    for (const a of d.assets) {
      const file = files.get(a.fileId),
        preview = a.previewFileId && files.get(a.previewFileId)
      if (
        (owners.get(a.fileId) ?? 0) > 1 ||
        (preview && (!same(preview) || !preview.mimeType.startsWith('image/') || owners.has(preview.id)))
      ) {
        invalid = true
        break
      }
      if (!file) continue
      if (!same(file) || file.mimeType !== a.mimeType) {
        invalid = true
        break
      }
      if (preview) previews.push(preview.id)
      const asset = toAsset(file, preview ? preview.id : undefined)
      if (a.durationMs && !asset.duration) asset.duration = a.durationMs / 1000
      assets.push(asset)
    }
    if (
      invalid ||
      !assets.length ||
      (['short', 'live'].includes(d.kind) && !assets[0].mime.startsWith('video/'))
    ) {
      review.add(f.id)
      continue
    }
    for (const a of assets) {
      claimed.add(a.id)
      const old = routes.get(JSON.stringify(['legacy', a.id]))
      if (old) aliases[old] = postId
    }
    previews.forEach((id) => claimed.add(id))
    posts.push({
      id: postId,
      channel: channel(d.platform, d.creator.handle, f.roots[0], d.creator.name, d.creator.id),
      saved: new Date(d.savedAt).toISOString(),
      kind: d.kind,
      caption: d.caption ?? '',
      assets,
      missing: d.assets.length - assets.length,
      source: 'drive',
    })
  }
  const explicitAvatars = new Map<string, Asset>()
  const groupedLegacy = new Map<
    string,
    {
      f: FileRow & { roots: string[] }
      data: NonNullable<ReturnType<typeof legacy>>
      kind: Kind
      saved: string
    }[]
  >()

  function savedAt(f: FileRow, data: NonNullable<ReturnType<typeof legacy>>) {
    if (f.createdTime && Number.isFinite(Date.parse(f.createdTime)))
      return new Date(f.createdTime).toISOString()
    if (f.modifiedTime && Number.isFinite(Date.parse(f.modifiedTime)))
      return new Date(f.modifiedTime).toISOString()
    if (data.exactTime && Number.isFinite(Date.parse(data.exactTime)))
      return new Date(data.exactTime).toISOString()
    return data.date
  }

  for (const f of files.values()) {
    yield
    if (claimed.has(f.id)) continue
    const avatarFor = f.mimeType.startsWith('image/') ? explicitAvatarHandle(f.name) : undefined
    if (avatarFor) {
      const a = toAsset(f)
      if (a.width && a.height && a.width * a.height <= maxAvatarPixels)
        explicitAvatars.set(f.roots[0] + ':' + avatarFor.toLowerCase(), a)
      continue
    }
    const data = legacy(f.name)
    if (!data || (['live', 'short'].includes(data.kind) && !f.mimeType.startsWith('video/'))) {
      review.add(f.id)
      continue
    }
    const kind: Kind =
      data.kind === 'post' && data.platform === 'tiktok' && f.mimeType.startsWith('video/')
        ? 'short'
        : data.kind
    const saved = savedAt(f, data)
    if (data.slide !== undefined && kind !== 'live') {
      const parent = f.parents?.[0] ?? f.roots[0]
      const bucketKey = JSON.stringify([
        f.roots[0],
        parent,
        data.platform,
        kind,
        data.handle,
        data.date,
        data.caption,
      ])
      const list = groupedLegacy.get(bucketKey) ?? []
      list.push({ f, data, kind, saved })
      groupedLegacy.set(bucketKey, list)
      continue
    }
    posts.push({
      id: resolve('legacy', f.id),
      channel: channel(data.platform, data.handle, f.roots[0]),
      kind,
      saved,
      caption: data.caption,
      assets: [toAsset(f)],
      source: 'drive',
    })
  }

  for (const group of groupedLegacy.values()) {
    yield
    // Group uploads chronologically so parallel slide uploads stay together while later re-uploads split cleanly.
    group.sort(
      (a, b) =>
        a.saved.localeCompare(b.saved) ||
        (a.data.slide ?? 0) - (b.data.slide ?? 0) ||
        a.f.id.localeCompare(b.f.id),
    )
    const batches: (typeof group)[] = []
    let current: typeof group = []
    let seenSlides = new Set<number>()
    for (const item of group) {
      const slide = item.data.slide ?? 0
      if (seenSlides.has(slide)) {
        current.sort((a, b) => (a.data.slide ?? 0) - (b.data.slide ?? 0) || a.f.id.localeCompare(b.f.id))
        batches.push(current)
        current = []
        seenSlides = new Set<number>()
      }
      seenSlides.add(slide)
      current.push(item)
    }
    if (current.length) {
      current.sort((a, b) => (a.data.slide ?? 0) - (b.data.slide ?? 0) || a.f.id.localeCompare(b.f.id))
      batches.push(current)
    }

    for (const batch of batches) {
      const first = batch[0]
      const postId = resolve('legacy', first.f.id)
      for (let i = 1; i < batch.length; i++) {
        const prevKey = routes.get(JSON.stringify(['legacy', batch[i].f.id]))
        if (prevKey && prevKey !== postId) aliases[prevKey] = postId
      }
      posts.push({
        id: postId,
        channel: channel(first.data.platform, first.data.handle, first.f.roots[0]),
        kind: first.kind,
        saved: batch.reduce((max, item) => (item.saved > max ? item.saved : max), first.saved),
        caption: first.data.caption,
        assets: batch.map((item) => toAsset(item.f)),
        source: 'drive',
      })
    }
  }

  // Pick a verified image asset per channel (explicit avatar file or most recent suitable photo in archive).
  const bestAvatar = new Map<string, { asset: Asset; saved: string; preferred: boolean }>()
  for (const p of [...posts].sort((a, b) => b.saved.localeCompare(a.saved))) {
    yield
    const c = p.channel
    const explicit = [...explicitAvatars.entries()].find(([k]) =>
      k.endsWith(':' + c.handle.toLowerCase()),
    )?.[1]
    if (explicit) {
      bestAvatar.set(c.id, { asset: explicit, saved: p.saved, preferred: true })
      continue
    }
    for (const a of p.assets) {
      const bytes = Number(a.size)
      if (
        !a.mime.startsWith('image/') ||
        !Number.isFinite(bytes) ||
        bytes <= 0 ||
        bytes > maxAvatarBytes ||
        !a.width ||
        !a.height ||
        a.width * a.height > maxAvatarPixels
      )
        continue
      const preferred = bytes <= preferredAvatarBytes
      const prior = bestAvatar.get(c.id)
      if (!prior || (!prior.preferred && preferred)) {
        bestAvatar.set(c.id, { asset: a, saved: p.saved, preferred })
      }
      if (preferred) break
    }
  }
  // Kanal tanpa foto memakai cuplikan video terbarunya.
  const footage = new Map<string, Asset>()
  for (const p of [...posts].sort((a, b) => a.saved.localeCompare(b.saved)))
    for (const a of p.assets) if (a.mime.startsWith('video/')) footage.set(p.channel.id, a)
  for (const p of posts) {
    const chosen = bestAvatar.get(p.channel.id)?.asset ?? footage.get(p.channel.id)
    if (chosen) p.channel.avatarAsset = chosen
  }
  return { posts, review: [...review], aliases, routes }
}
