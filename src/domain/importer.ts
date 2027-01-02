import { z } from 'zod'
import { matroska, type Channel, type Kind, type Platform, type Asset, type Post } from './model'
export const folder = 'application/vnd.google-apps.folder'
export const validId = /^[a-zA-Z0-9_-]{1,256}$/
export const media =
  /^(image\/(jpeg|png|webp|avif|heic|gif)|video\/(mp4|webm|quicktime|mp2ts?|x-flv|x-matroska|matroska)|audio\/(mp4|mpeg|x-m4a))$/
/** Dinaikkan bila daftar tipe di atas bertambah, supaya file yang dulu dilewati dibaca lagi. */
export const mediaVersion = 2
export const isSidecar = (name: string) => /^rk-post-[a-zA-Z0-9_-]+\.v1\.json$/.test(name)
const platforms = {
  tt: 'tiktok',
  ig: 'instagram',
  tw: 'x',
  sr: 'showroom',
  idn: 'idn',
  yt: 'youtube',
} as const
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

export type Parsed = {
  /** Akhiran salinan seperti ` (1)`, kosong untuk nama asli. */
  copy: string
  date: string
  handle: string
  platform: Platform
  kind: Kind
  slide?: number
  caption: string
  exactTime?: string
}
const days = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu']
/** Beberapa arsip sudah menyertakan awalan file dalam nama kreator. Jaga ejaan dan garis bawah lainnya. */
export function youtubeName(value: string) {
  const name = value.trim()
  return name.replace(/^(?:@?yt_post_\s*)+/i, '') || name
}
/** Nama bawaan unduhan Telegram, misalnya `-1234567890123456789_121` atau `2_1234567890123456789`. */
const telegram =
  /^(?:-?\d{15,}_\d{1,6}|\d_\d{15,}|(?:photo|video)_(?:\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}|\d{15,}(?:_[a-z])?))(?:\[\d+\])?$/i
/** Memisahkan akhiran ` (1)` atau ` (1) (1)` dari nama. Tanda kurung di dalam caption tidak disentuh. */
export function original(name: string): [string, string] {
  const m =
    /^(.*_(?:\d{2}-\d{2}-\d{4}(?:_\d{1,3}){0,2}(?:_audio)?|\d{8}-\d{6}))((?: \(\d+\))+)((?:_\d{13})?\.[a-z0-9]+)$/i.exec(
      name,
    )
  if (m) return [m[1] + m[3], m[2]]
  const t = /^(.*?)((?: \(\d+\))+)(\.[a-z0-9]+)$/i.exec(name)
  return t && telegram.test(t[1]) ? [t[1] + t[3], t[2]] : [name, '']
}

/**
 * RaKeepsake: `{plat}_{tipe}_{handle}_{hari}_{dd-mm-yyyy}[_{slide}][_{caption}][_{nomor salinan}].{ext}`.
 * YouTube memakai nama kanal bebas dan satu judul utuh setelah tanggal, tanpa nomor slide.
 */
export function legacy(full: string): Parsed | undefined {
  // ` (1)` ditambahkan pengelola file saat namanya bentrok. Isinya bisa saja postingan lain.
  const [name, copy] = original(full)
  const yt =
    /^yt_post_([^\r\n]{1,128}?)_([a-z]+)_(\d{2})-(\d{2})-(\d{4})(?:_([^\r\n]{1,1024}))?\.(?:mp4|mkv)$/i.exec(
      name,
    )
  if (yt) {
    const [, channel, weekday, d, month, y, title = ''] = yt
    const parsed = validDate(y, month, d)
    if (!channel.trim() || !parsed || days[parsed.dt.getUTCDay()] !== weekday.toLowerCase()) return
    return {
      copy,
      date: parsed.date,
      handle: youtubeName(channel),
      platform: platforms.yt,
      kind: 'post',
      caption: title.trim(),
    }
  }
  const m =
    /^(tt|tw|ig|sr|idn)_(post|story|live|reel)_([\p{L}\p{N}_.-]{1,128})_([a-z]+)_(\d{2})-(\d{2})-(\d{4})(?:_(\d{1,3}))?(?:_([^_]{1,200}))?(?:_(?:\d{2,4}|\d{13}))?\.(jpe?g|avif|heic|gif|webp|png|mp4|mkv|webm|mov|ts|flv|m4a|mp3)$/iu.exec(
      name,
    )
  if (m) {
    const [, , type, handle, weekday, d, month, y, slot, tail = ''] = m
    const parsed = validDate(y, month, d)
    if (!parsed || days[parsed.dt.getUTCDay()] !== weekday.toLowerCase()) return
    return {
      copy,
      date: parsed.date,
      handle,
      platform: platforms[m[1].toLowerCase() as keyof typeof platforms],
      kind: kinds[type.toLowerCase() as keyof typeof kinds],
      slide: slot ? Number(slot) : undefined,
      // `_02_02` berarti slide 2 dengan nomor salinan 2. Angka 13 digit adalah cap waktu.
      // `_audio` adalah suara postingan TikTok yang disimpan terpisah.
      caption:
        (slot && /^\d{2}$/.test(tail)) || /^\d{13}$/.test(tail) || /^audio$/i.test(tail) ? '' : tail.trim(),
    }
  }
  const live =
    /^([\p{L}\p{N}_.-]{1,128})_(IDN|SR)_[a-z0-9_-]*_(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})\.(mp4|mkv|webm|mov|ts|flv)$/iu.exec(
      name,
    )
  if (!live) return
  const [, handle, plat, y, month, d, hh, mm, ss] = live
  const parsed = validDate(y, month, d)
  if (!parsed || Number(hh) > 23 || Number(mm) > 59 || Number(ss) > 59) return
  return {
    copy,
    date: parsed.date,
    handle,
    platform: plat.toLowerCase() === 'idn' ? 'idn' : 'showroom',
    kind: 'live',
    caption: '',
    exactTime: `${parsed.date}T${hh}:${mm}:${ss}`,
  }
}
/** Nama di luar pola RaKeepsake. Kanalnya diambil dari bagian depan nama file, tanpa mencari ke mana pun. */
export function guessed(full: string): Parsed {
  const copy = /(?: \(\d+\))*(?=\.[^.]*$)/.exec(full)?.[0] ?? '',
    stem = full
      .replace(/\.[^.]*$/, '')
      .replace(/(?: \(\d+\))+$/, '')
      .trim()
  // Isinya hanya nomor, jadi semuanya masuk satu kanal, bukan satu kanal per file.
  if (telegram.test(stem))
    return { copy, date: '1970-01-01', handle: 'Telegram', platform: 'lain', kind: 'post', caption: '' }
  const tag = /^(tt|tw|ig|sr|idn|yt)_(?:(post|story|live|reel)_)?(?=.)/i.exec(stem),
    rest = tag ? stem.slice(tag[0].length) : stem
  // Nama akun berakhir di tanggal, atau di deretan angka panjang seperti nomor foto kamera.
  const cut =
    /[^\d](?:(\d{2})-(\d{2})-(\d{4})|(\d{4})-?(\d{2})-?(\d{2}))(?!\d)/.exec(rest) ??
    /[^\d]\d{4,}(?!\d)/.exec(rest)
  const head = (cut ? rest.slice(0, cut.index) : rest.replace(/_\d{1,3}$/, '')).replace(
    new RegExp('_(?:' + days.join('|') + ')$', 'i'),
    '',
  )
  const handle = (tag ? head : head.replace(/^[\s_.-]+|[\s_.-]+$/g, '')) || rest || 'Tanpa nama'
  const suffix = cut ? rest.slice(cut.index + cut[0].length) : ''
  const youtube = tag?.[1].toLowerCase() === 'yt'
  const [, slot, tail = ''] = /^(?:_(\d{1,3})(?=_|$))?(.*)$/s.exec(suffix)!
  const caption = tail.replace(/[\s_]+/g, ' ').trim(),
    date = cut?.[3] ? validDate(cut[3], cut[2], cut[1]) : cut?.[4] && validDate(cut[4], cut[5], cut[6])
  return {
    copy,
    date: (date && date.date) || '1970-01-01',
    handle: (youtube ? youtubeName(handle) : handle).slice(0, 128),
    platform: tag ? platforms[tag[1].toLowerCase() as keyof typeof platforms] : 'lain',
    kind: tag?.[2] ? kinds[tag[2].toLowerCase() as keyof typeof kinds] : 'post',
    slide: slot && !youtube ? Number(slot) : undefined,
    // Sisa berupa angka dan kode, misalnya jam atau `WA0003`, bukan caption.
    caption: youtube ? suffix.replace(/^_/, '').trim() : /\p{L}{3}/u.test(caption) ? caption : '',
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
  platform: z.enum(Object.values(platforms)),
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
export const isMkv = (f: FileRow) =>
  /\.mkv$/i.test(f.name) &&
  /^(video\/x-matroska|video\/matroska|application\/(x-matroska|octet-stream))$/.test(f.mimeType)
export const mediaFile = (f: FileRow) => media.test(f.mimeType) || isMkv(f)
export function extensionOk(f: FileRow) {
  const ext = f.name.toLowerCase().split('.').pop()!
  const type = f.mimeType.split('/')[1]
  if (ext === 'ts' || ext === 'flv') return ext === 'ts' ? /^mp2ts?$/.test(type) : type === 'x-flv'
  // Drive menamai tipe audio dari isinya, jadi `.m4a` bisa saja berisi MP3.
  if (ext === 'm4a' || ext === 'mp3') return f.mimeType.startsWith('audio/')
  return (ext === 'jpg' ? 'jpeg' : ext === 'mov' ? 'quicktime' : ext) === type
}
export const readable = (f: FileRow) =>
  validId.test(f.id) && !f.trashed && !f.driveId && f.capabilities?.canDownload === true
export function toAsset(row: NodeRow, preview?: string): Asset {
  const info = row.videoMediaMetadata ?? row.imageMediaMetadata
  return {
    id: row.id,
    mime: isMkv(row) ? matroska : row.mimeType,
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
  // Pakai kembali ID kanal lama untuk foto pilihan dan tautan profil di sumber yang sama.
  for (const [key, id] of routes) {
    if (!key.startsWith('["channel",') || !/yt_post_/i.test(key)) continue
    const [, root, platform, handle] = JSON.parse(key) as string[]
    if (platform !== 'youtube' && platform !== 'lain') continue
    const clean = youtubeName(handle)
    if (clean === handle) continue
    const target = JSON.stringify(['channel', root, 'youtube', clean])
    if (!routes.has(target)) routes.set(target, id)
  }
  const resolve = (...keys: string[]) => {
    const key = JSON.stringify(keys)
    if (!routes.has(key)) routes.set(key, crypto.randomUUID())
    return routes.get(key)!
  }
  const files = new Map<string, NodeRow>()
  // Urutan tetap, supaya salinan yang dipilih untuk tampil tidak berganti antarsinkronisasi.
  for (const f of [...nodes].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    yield
    if (readable(f) && mediaFile(f) && (isMkv(f) || extensionOk(f))) files.set(f.id, f)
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
    guess = false,
  ): Channel {
    // Metadata lama juga bisa berasal langsung dari indeks lokal, tanpa melewati parser nama file.
    if (platform === 'youtube') {
      handle = youtubeName(handle)
      name = youtubeName(name)
    }
    return {
      id: stable ? resolve('canonical', platform, stable) : resolve('channel', root, platform, handle),
      platform,
      handle,
      name,
      count: 0,
      types: [],
      ...(guess ? { guess } : {}),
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
      if (!same(file) || (file.mimeType !== a.mimeType && !(isMkv(file) && a.mimeType === matroska))) {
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
  const youtubeAvatars = new Map<string, Asset>()
  const groupedLegacy = new Map<
    string,
    {
      f: FileRow & { roots: string[] }
      data: Parsed
      kind: Kind
      saved: string
      guess: boolean
    }[]
  >()

  function savedAt(f: FileRow, data: Parsed) {
    if (f.createdTime && Number.isFinite(Date.parse(f.createdTime)))
      return new Date(f.createdTime).toISOString()
    if (f.modifiedTime && Number.isFinite(Date.parse(f.modifiedTime)))
      return new Date(f.modifiedTime).toISOString()
    if (data.exactTime && Number.isFinite(Date.parse(data.exactTime)))
      return new Date(data.exactTime).toISOString()
    return data.date
  }

  // Salinan dengan nama asal dan ukuran yang sama cukup tampil sekali.
  const same = (f: NodeRow, name: string) => JSON.stringify([f.parents?.[0] ?? f.roots[0], name, f.size])
  const shown = new Set<string>()
  for (const f of files.values()) {
    if (original(f.name)[1]) continue
    const key = same(f, f.name)
    // Drive membolehkan dua file bernama persis sama. Nomor Telegram yang sama berarti media yang sama.
    if (shown.has(key) && f.size && !claimed.has(f.id) && telegram.test(f.name.replace(/\.[^.]*$/, ''))) {
      claimed.add(f.id)
      review.add(f.id)
    }
    shown.add(key)
  }

  for (const f of files.values()) {
    yield
    if (claimed.has(f.id)) continue
    const [base, copied] = original(f.name)
    if (copied && f.size) {
      const key = same(f, base)
      if (shown.has(key)) {
        review.add(f.id)
        continue
      }
      shown.add(key)
    }
    const youtubeAvatar = f.mimeType.startsWith('image/')
      ? /^yt_avatar_([^\r\n]{1,128})\.(jpe?g|avif|heic|gif|webp|png)$/i.exec(f.name)?.[1].trim()
      : undefined
    if (youtubeAvatar) {
      const a = toAsset(f)
      const size = Number(a.size)
      if (
        size > 0 &&
        size <= maxAvatarBytes &&
        a.width &&
        a.height &&
        a.width * a.height <= maxAvatarPixels
      ) {
        youtubeAvatars.set(JSON.stringify([f.roots[0], youtubeName(youtubeAvatar).toLowerCase()]), a)
      }
      continue
    }
    const avatarFor = f.mimeType.startsWith('image/') ? explicitAvatarHandle(f.name) : undefined
    if (avatarFor) {
      const a = toAsset(f)
      if (a.width && a.height && a.width * a.height <= maxAvatarPixels)
        explicitAvatars.set(f.roots[0] + ':' + avatarFor.toLowerCase(), a)
      continue
    }
    const known = legacy(f.name),
      data = known ?? guessed(f.name),
      guess = !known
    const videoFile = f.mimeType.startsWith('video/') || isMkv(f)
    const kind: Kind = f.mimeType.startsWith('audio/')
      ? 'post'
      : ['live', 'short'].includes(data.kind) && !videoFile
        ? 'post'
        : data.kind === 'post' && data.platform === 'tiktok' && videoFile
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
        data.copy,
      ])
      const list = groupedLegacy.get(bucketKey) ?? []
      list.push({ f, data, kind, saved, guess })
      groupedLegacy.set(bucketKey, list)
      continue
    }
    posts.push({
      id: resolve('legacy', f.id),
      channel: channel(data.platform, data.handle, f.roots[0], undefined, undefined, guess),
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
        channel: channel(
          first.data.platform,
          first.data.handle,
          first.f.roots[0],
          undefined,
          undefined,
          first.guess,
        ),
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
    if (c.platform === 'youtube') {
      const root = files.get(p.assets[0].id)?.roots[0]
      const photo = youtubeAvatars.get(JSON.stringify([root, c.handle.toLowerCase()]))
      if (photo) bestAvatar.set(c.id, { asset: photo, saved: p.saved, preferred: true })
      continue
    }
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
    for (const a of p.assets) {
      if (!a.mime.startsWith('video/')) continue
      if (p.channel.platform === 'youtube') a.longForm = true
      footage.set(p.channel.id, a)
    }
  for (const p of posts) {
    const chosen =
      bestAvatar.get(p.channel.id)?.asset ??
      (p.channel.platform !== 'youtube' ? footage.get(p.channel.id) : undefined)
    if (chosen) p.channel.avatarAsset = chosen
  }
  return { posts, review: [...review], aliases, routes }
}
