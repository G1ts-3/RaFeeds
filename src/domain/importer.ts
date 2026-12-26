import { z } from 'zod'
import { type Channel, type Kind, type Platform, type Asset, type Post } from './model'
export const folder = 'application/vnd.google-apps.folder'
export const validId = /^[a-zA-Z0-9_-]{1,256}$/
export const media = /^(image\/(jpeg|png|webp|avif|heic|gif)|video\/(mp4|webm|quicktime))$/
export const isSidecar = (name: string) => /^rk-post-[a-zA-Z0-9_-]+\.v1\.json$/.test(name)
const platforms = { tt: 'tiktok', ig: 'instagram', tw: 'x', sr: 'showroom', idn: 'idn' } as const
const kinds = { post: 'post', story: 'story', live: 'live', reel: 'short' } as const
export function legacy(name: string) {
  const m =
    /^(tt|tw|ig|sr|idn)_(post|story|live|reel)_([\p{L}\p{N}_.-]{1,128})_([a-z]+)_(\d{2})-(\d{2})-(\d{4})\.(jpe?g|avif|heic|gif|webp|png|mp4|webm|mov)$/iu.exec(
      name,
    )
  if (!m) return
  const [, , type, handle, weekday, d, month, y] = m
  const date = y + '-' + month + '-' + d,
    dt = new Date(date + 'T00:00:00Z')
  if (
    !Number.isFinite(+dt) ||
    dt.toISOString().slice(0, 10) !== date ||
    ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'][dt.getUTCDay()] !== weekday.toLowerCase()
  )
    return
  return {
    date,
    handle,
    platform: platforms[m[1].toLowerCase() as keyof typeof platforms],
    kind: kinds[type.toLowerCase() as keyof typeof kinds],
  }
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
export function assemble(nodes: NodeRow[], routes: RouteMap = new Map()) {
  const resolve = (...keys: string[]) => {
    const key = JSON.stringify(keys)
    if (!routes.has(key)) routes.set(key, crypto.randomUUID())
    return routes.get(key)!
  }
  const files = new Map(
    nodes.filter((f) => readable(f) && media.test(f.mimeType) && extensionOk(f)).map((f) => [f.id, f]),
  )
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
  for (const f of files.values()) {
    if (claimed.has(f.id)) continue
    const data = legacy(f.name)
    if (!data || (['live', 'short'].includes(data.kind) && !f.mimeType.startsWith('video/'))) {
      review.add(f.id)
      continue
    }
    const kind: Kind =
      data.kind === 'post' && data.platform === 'tiktok' && f.mimeType.startsWith('video/')
        ? 'short'
        : data.kind
    const saved =
      f.createdTime && Number.isFinite(Date.parse(f.createdTime))
        ? new Date(f.createdTime).toISOString()
        : data.date
    posts.push({
      id: resolve('legacy', f.id),
      channel: channel(data.platform, data.handle, f.roots[0]),
      kind,
      saved,
      caption: '',
      assets: [toAsset(f)],
      source: 'drive',
    })
  }
  return { posts, review: [...review], aliases, routes }
}
