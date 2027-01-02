export const platforms = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  x: 'X',
  showroom: 'SHOWROOM',
  idn: 'IDN',
  youtube: 'YouTube',
  lain: 'Lainnya',
} as const
export type Platform = keyof typeof platforms
export type Kind = 'story' | 'live' | 'post' | 'short'
export const matroska = 'video/x-matroska'
export interface Channel {
  id: string
  platform: Platform
  handle: string
  name: string
  avatar?: string
  avatarAsset?: Asset
  count: number
  types: string[]
  sample?: string
  /** Nama kanal ditebak dari nama file, jadi foto profil publiknya tidak dicari. */
  guess?: boolean
}
/** Nama kanal YouTube di nama berkas belum tentu berupa @handle. */
export const channelLabel = (c: Channel) => (c.platform === 'youtube' ? c.handle : '@' + c.handle)
export interface Asset {
  id: string
  mime: string
  version: string
  width?: number
  height?: number
  duration?: number
  /** Video satuan yang dimulai atas ketukan dan mendukung lanjut menonton. */
  longForm?: true
  size?: string
  preview?: string
  local?: string
  link?: string
}
export interface Post {
  id: string
  channel: Channel
  kind: Kind
  caption: string
  saved: string
  assets: Asset[]
  source: string
  missing?: number
}
export interface Mark {
  favorite?: boolean
  saved?: boolean
  /** Kapan ditandai, untuk urutan di Koleksi. */
  favoriteAt?: number
  savedAt?: number
  seen?: number
  slide?: number
  progress?: { id: string; version: string; time: number; duration: number; updated: number }
}
export type Marks = Record<string, Mark>
export type Theme = 'Sistem' | 'Terang' | 'Gelap'
export interface Prefs {
  theme: Theme
  saver: boolean
  groups: string[][]
  /** Foto profil pilihan pengguna per kanal, data URL persegi kecil. */
  faces?: Record<string, string>
  /** Aplikasi Android: ambil foto profil publik dari media sosial. Bawaan menyala. */
  webFaces?: boolean
}
export const defaults: Prefs = { theme: 'Sistem', saver: false, groups: [] }
export type Scope = { accountKey: string; space: 'creator' | 'oshi'; sourceKey: string; epoch: number }
export type Lease = { src: string; dispose: () => void }
export type Filter = {
  mode?: 'feed' | 'stories' | 'clips' | 'live'
  q?: string
  type?: string
  platform?: string
  source?: string
  from?: string
  to?: string
  channels?: string[]
  ids?: string[]
  /** Sebanyak ini `ids` pertama tampil sesuai urutannya. Sisanya menurut tanggal arsip. */
  pinned?: number
}
/** Bisa diputar, termasuk yang hanya berisi suara. */
export const video = (a: Asset) => /^(video|audio)\//.test(a.mime)
export const audio = (a: Asset) => a.mime.startsWith('audio/')
export const typeOf = (p: Post) =>
  p.kind === 'story'
    ? 'Story'
    : p.kind === 'live'
      ? 'Live'
      : p.assets.every(audio)
        ? 'Audio'
        : p.assets.some(video)
          ? 'Video'
          : 'Foto'
export const fmt = (t: number) =>
  [...(t >= 3600 ? [Math.floor(t / 3600)] : []), Math.floor(t / 60) % 60, Math.floor(t % 60)]
    .map((v, i) => String(v).padStart(i || t < 3600 ? 2 : 1, '0'))
    .join(':')
export function day(p: Post) {
  if (p.saved.length === 10) return p.saved
  const date = new Date(p.saved)
  if (p.source === 'demo') return new Date(+date + 7 * 3600000).toISOString().slice(0, 10)
  return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
const dateFormat = [
  new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }),
  new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
]
export function dateLabel(p: Post, full = false) {
  return dateFormat[Number(full)].format(new Date(day(p) + 'T12:00:00'))
}
export const normalized = (s: string) => s.normalize('NFKC').toLocaleLowerCase('id-ID').trim()
export function searchText(p: Post) {
  return normalized(
    [p.channel.name, '@' + p.channel.handle, p.caption, day(p), dateLabel(p, true), dateLabel(p)].join(' '),
  )
}
export function match(p: Post, f: Filter) {
  if (
    (f.mode === 'feed' && p.kind === 'story') ||
    (f.mode === 'stories' && p.kind !== 'story') ||
    (f.mode === 'clips' && p.kind !== 'short') ||
    (f.mode === 'live' && p.kind !== 'live')
  )
    return false
  if (
    (f.channels && !f.channels.includes(p.channel.id)) ||
    (f.type && typeOf(p) !== f.type) ||
    (f.source && p.source !== f.source) ||
    (f.platform && p.channel.platform !== f.platform) ||
    (f.ids && !f.ids.includes(p.id))
  )
    return false
  if ((f.from && day(p) < f.from) || (f.to && day(p) > f.to)) return false
  return !f.q || searchText(p).includes(normalized(f.q.slice(0, 128)))
}
export function resume(p: Post, m?: Mark) {
  const a = p.assets[0],
    r = m?.progress
  return r && r.id === a.id && r.version === a.version && r.time >= 10 && r.duration - r.time > 15
    ? r.time
    : 0
}
export function mergeMarks(list: Mark[]): Mark {
  const best = list.sort((a, b) => (b.progress?.updated ?? 0) - (a.progress?.updated ?? 0))[0]
  return {
    favorite: list.some((m) => m.favorite),
    saved: list.some((m) => m.saved),
    favoriteAt: Math.max(0, ...list.map((m) => m.favoriteAt ?? 0)) || undefined,
    savedAt: Math.max(0, ...list.map((m) => m.savedAt ?? 0)) || undefined,
    seen: Math.max(0, ...list.map((m) => m.seen ?? 0)),
    progress: best?.progress,
    slide: best?.slide,
  }
}
/** Kanal yang dihubungkan, atau akun yang sama dari folder lain, dihitung satu profil. */
export const profileKey = (c: Channel, groups: string[][]) =>
  groups.find((g) => g.includes(c.id))?.[0] ?? c.platform + ':' + c.handle.toLowerCase()
/** Satu lingkaran Story per profil. `items` terurut dari yang terbaru. */
export function storyRings(items: Post[], groups: string[][], seen: (p: Post) => boolean) {
  const rings = new Map<string, Post[]>()
  for (const p of items) {
    const key = profileKey(p.channel, groups),
      ring = rings.get(key)
    if (!ring) rings.set(key, [p])
    else if (day(ring[0]) === day(p)) ring.unshift(p)
  }
  // Dibuka dari Story pertama yang belum dilihat pada hari terbarunya.
  return [...rings.values()]
    .map((ring) => ({ p: ring.find((p) => !seen(p)) ?? ring[0], seen: ring.every(seen) }))
    .sort((a, b) => Number(a.seen) - Number(b.seen))
}
export function mediaRatio(p: Pick<Post, 'kind' | 'channel'>, a?: Pick<Asset, 'width' | 'height'>, fallback = 1) {
  if (a?.width && a?.height) return a.width / a.height
  if (p.kind === 'live' || (p.channel.platform === 'youtube' && p.kind !== 'short')) return 16 / 9
  return fallback
}
