import { openDB, deleteDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  typeOf,
  mergeMarks,
  match,
  normalized,
  searchText,
  type Channel,
  type Filter,
  type Mark,
  type Marks,
  type Post,
  type Prefs,
  type Scope,
  type Lease,
} from '../domain/model'
type SearchRow = { id: string; rank: number; text: string }
export interface Schema extends DBSchema {
  search: { key: [number, string]; value: SearchRow }
  posts: {
    key: string
    value: Post & { rank?: number }
    indexes: {
      category: [string, number, string]
      recent: [number, string]
      timeline: [string, string]
      channel: [string, string, string]
    }
  }
  marks: { key: string; value: Mark }
  prefs: { key: string; value: Prefs }
  channels: { key: string; value: Channel }
  sync: { key: string; value: unknown }
  nodes: { key: string; value: unknown }
}
export type DB = IDBPDatabase<Schema>
export type MkvState = {
  time: number
  duration: number
  ready: boolean
  buffering: boolean
  ended: boolean
  width?: number
  height?: number
  error?: string
}
export type SyncResult = {
  added: number
  /** ID lokal postingan baru di linimasa, tanpa Story. */
  addedFeed?: string[]
  removed?: string[]
  changed?: boolean
  replaced?: boolean
  limited?: boolean
  review?: number
  missing?: boolean
}
export interface Source {
  scope: Scope
  db: DB
  name: string
  signal: AbortSignal
  sync: (onProgress: (total: number) => void, rebuild?: boolean, abort?: AbortSignal) => Promise<SyncResult>
  open: (
    asset: Post['assets'][number],
    signal: AbortSignal,
    preview?: boolean,
    width?: number,
  ) => Promise<Lease>
  /** Foto profil akun Google. */
  photo?: string
  /** Aplikasi Android: pratinjau dan video dilayani langsung, dengan cache di HP. */
  direct?: boolean
  mkvSurface?: (
    asset: Post['assets'][number],
    bounds: URLSearchParams,
    signal: AbortSignal,
  ) => Promise<{
    place: (bounds: URLSearchParams) => void
    seek: (seconds: number) => void
    state: () => Promise<MkvState | undefined>
  }>
  /** Nama untuk file yang diunduh di browser. */
  fileName: (asset: Post['assets'][number]) => Promise<string>
  prefetch?: (asset: Post['assets'][number], fresh: boolean) => void
  probe?: (asset: Post['assets'][number], signal: AbortSignal) => Promise<void>
  close: (erase: boolean) => Promise<void>
}
export const namespace = (s: Scope) => JSON.stringify(['rafeeds', s.accountKey, s.space, s.sourceKey])
export async function database(scope: Scope) {
  const db = await openDB<Schema>(namespace(scope), 3, {
    async upgrade(db, previous, _target, tx) {
      const search = db.createObjectStore('search', { keyPath: ['rank', 'id'] })
      if (previous > 0) {
        const store = tx.objectStore('posts')
        store.createIndex('category', ['kind', 'rank', 'id'])
        if (previous < 2) store.createIndex('recent', ['rank', 'id'])
        let row = await store.openCursor()
        while (row) {
          const rank = -Date.parse(row.value.saved)
          await row.update({ ...row.value, rank })
          await search.put({ id: row.value.id, rank, text: searchText(row.value) })
          row = await row.continue()
        }
        return
      }
      const posts = db.createObjectStore('posts', { keyPath: 'id' })
      posts.createIndex('category', ['kind', 'rank', 'id'])
      posts.createIndex('recent', ['rank', 'id'])
      posts.createIndex('timeline', ['saved', 'id'])
      posts.createIndex('channel', ['channel.id', 'saved', 'id'])
      db.createObjectStore('marks')
      db.createObjectStore('prefs')
      db.createObjectStore('channels', { keyPath: 'id' })
      db.createObjectStore('sync')
      db.createObjectStore('nodes')
    },
    blocking() {
      db.close()
    },
    blocked() {
      window.dispatchEvent(new Event('rafeeds:blocked'))
    },
  })
  return db
}
export async function closeDB(db: DB, erase: boolean) {
  const name = db.name
  db.close()
  if (erase)
    await deleteDB(name, {
      blocked() {
        window.dispatchEvent(new Event('rafeeds:blocked'))
      },
    })
}
/** Catatan file dibaca bertahap. Ribuan baris sekaligus membekukan guliran di HP. */
export async function allNodes(db: DB) {
  const store = db.transaction('nodes').store,
    all: unknown[] = []
  let range: IDBKeyRange | undefined
  for (;;) {
    const [keys, rows] = await Promise.all([store.getAllKeys(range, 200), store.getAll(range, 200)])
    for (const row of rows) all.push(row)
    if (rows.length < 200) return all
    range = IDBKeyRange.lowerBound(keys.at(-1)!, true)
  }
}
/** ID lama yang postingannya sudah menyatu dengan postingan lain. */
export async function movedIds(db: DB) {
  const tx = db.transaction(['sync', 'posts']),
    sync = tx.objectStore('sync'),
    range = IDBKeyRange.bound('alias:', 'alias;', false, true)
  const [keys, values] = await Promise.all([sync.getAllKeys(range), sync.getAll(range)])
  const live = await Promise.all(keys.map((k) => tx.objectStore('posts').getKey(String(k).slice(6))))
  return new Map(keys.flatMap((k, i) => (live[i] ? [] : [[String(k).slice(6), String(values[i])] as const])))
}
export async function getMarks(db: DB) {
  const tx = db.transaction('marks')
  const [keys, values] = await Promise.all([tx.store.getAllKeys(), tx.store.getAll()])
  return Object.fromEntries(keys.map((k, i) => [k, values[i]])) as Marks
}
export function channelsFor(posts: Post[]) {
  const map = new Map<string, Channel>()
  for (const p of [...posts].sort((a, b) => b.saved.localeCompare(a.saved))) {
    const c = map.get(p.channel.id) ?? { ...p.channel, types: [], count: 0, sample: p.id }
    if (!c.avatarAsset && p.channel.avatarAsset) c.avatarAsset = p.channel.avatarAsset
    if (!c.avatar && p.channel.avatar) c.avatar = p.channel.avatar
    if (!p.channel.guess) delete c.guess
    c.count++
    const type = typeOf(p)
    if (!c.types.includes(type)) c.types.push(type)
    map.set(c.id, c)
  }
  return [...map.values()]
}
export async function replacePosts(db: DB, posts: Post[], aliases: Record<string, string> = {}) {
  const tx = db.transaction(['posts', 'channels', 'marks', 'sync', 'search'], 'readwrite')
  const p = tx.objectStore('posts'),
    c = tx.objectStore('channels')
  const search = tx.objectStore('search')
  const removed: string[] = [],
    addedFeed: string[] = []
  let added = 0,
    changed = false
  void tx.objectStore('sync').delete('built')
  if (posts.length) {
    // Hanya baris yang berbeda yang ditulis. Arsip besar tidak ditulis ulang untuk satu unggahan baru.
    const fresh = new Map(posts.map((row) => [row.id, row]))
    const write = (row: Post) => {
      const rank = -Date.parse(row.saved)
      void p.put({ ...row, rank })
      void search.put({ id: row.id, rank, text: searchText(row) })
    }
    // Dibaca per potongan supaya layar tetap sempat digambar di sela-selanya.
    let range: IDBKeyRange | undefined
    for (;;) {
      const rows = await p.getAll(range, 100)
      for (const prev of rows) {
        const row = fresh.get(prev.id)
        fresh.delete(prev.id)
        if (row && JSON.stringify(prev) === JSON.stringify({ ...row, rank: -Date.parse(row.saved) })) continue
        changed = true
        if (!row || (prev.kind !== 'story' && row.kind === 'story')) removed.push(prev.id)
        void search.delete([prev.rank!, prev.id])
        if (row) write(row)
        else void p.delete(prev.id)
      }
      if (rows.length < 100) break
      range = IDBKeyRange.lowerBound(rows.at(-1)!.id, true)
    }
    added = fresh.size
    for (const row of fresh.values()) {
      if (row.kind !== 'story') addedFeed.push(row.id)
      write(row)
    }
    void c.clear()
  } else {
    for (const id of await p.getAllKeys()) removed.push(id)
    await Promise.all([p.clear(), c.clear(), search.clear()])
  }
  for (const row of channelsFor(posts)) void c.put(row)
  for (const [old, id] of Object.entries(aliases)) {
    void tx.objectStore('sync').put(id, 'alias:' + old)
    // Dibaca di transaksi yang sama, jadi tanda yang baru dibuat pengguna tidak tertimpa.
    const marks = tx.objectStore('marks'),
      from = await marks.get(old)
    if (!from) continue
    void marks.put(mergeMarks([(await marks.get(id)) ?? {}, from]), id)
    void marks.delete(old)
  }
  await tx.done
  return { added, addedFeed, removed, changed: changed || !!added || !!removed.length }
}
/** ID terbaru lebih dulu. Filter sederhana cukup membaca kunci indeks. */
export async function matchingIds(db: DB, filter: Filter) {
  const keys = Object.keys(filter).filter((k) => filter[k as keyof Filter])
  if (!keys.length) return db.getAllKeysFromIndex('posts', 'recent')
  if (keys.length === 1 && filter.mode === 'feed') {
    const stories = new Set(
      await db.getAllKeysFromIndex('posts', 'category', IDBKeyRange.bound(['story'], ['story', []])),
    )
    return (await db.getAllKeysFromIndex('posts', 'recent')).filter((id) => !stories.has(id))
  }
  return (await page(db, filter, undefined, 1e6)).items.map((p) => p.id)
}
export async function postsByIds(db: DB, ids: string[]) {
  const store = db.transaction('posts').store
  return (await Promise.all(ids.map((id) => store.get(id)))).filter((p) => !!p)
}
export async function clipIds(db: DB) {
  return db.getAllKeysFromIndex('posts', 'category', IDBKeyRange.bound(['short'], ['short', []]))
}
export type Cursor = [string, string]
export async function page(db: DB, filter: Filter = {}, after?: Cursor, limit = 18, signal?: AbortSignal) {
  const items: Post[] = []
  if (filter.ids?.length === 0 || filter.channels?.length === 0) return { items, next: undefined }
  if (filter.ids && !filter.q) {
    // Favorit, simpanan dan riwayat dibaca langsung, tanpa menelusuri seluruh arsip.
    const rank = (p: Post) => -Date.parse(p.saved)
    const compare = (a: [number, string], b: [number, string]) => a[0] - b[0] || indexedDB.cmp(a[1], b[1])
    const from = after && ([-Date.parse(after[0]), after[1]] as [number, string])
    const found = (await postsByIds(db, [...new Set(filter.ids)]))
      .filter((p) => match(p, filter) && (!from || compare([rank(p), p.id], from) > 0))
      .sort((a, b) => compare([rank(a), a.id], [rank(b), b.id]))
    if (filter.pinned) {
      const place = new Map(filter.ids.slice(0, filter.pinned).map((id, i) => [id, i])),
        at = (p: Post) => place.get(p.id) ?? Infinity
      found.sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)))
    }
    const last = found[limit - 1]
    return {
      items: found.slice(0, limit),
      next: found.length > limit && last ? ([last.saved, last.id] as Cursor) : undefined,
    }
  }
  const tx = db.transaction(['posts', 'search'])
  const posts = tx.objectStore('posts')
  const term = normalized(filter.q?.slice(0, 128) ?? '')
  const category =
    filter.mode === 'stories'
      ? 'story'
      : filter.mode === 'clips'
        ? 'short'
        : filter.mode === 'live'
          ? 'live'
          : undefined
  const start = after ? [-Date.parse(after[0]), after[1]] : undefined
  let bound = start ? IDBKeyRange.lowerBound(start, true) : undefined
  if (term) {
    // Keep text in timeline order. Full rows are read only for matching text.
    const search = tx.objectStore('search')
    while (items.length <= limit) {
      signal?.throwIfAborted()
      const batch = await search.getAll(bound, 512)
      for (const result of batch) {
        if (!result.text.includes(term)) continue
        const p = await posts.get(result.id)
        if (p && match(p, filter)) items.push(p)
        if (items.length > limit) break
      }
      if (batch.length < 512) break
      const last = batch.at(-1)!
      bound = IDBKeyRange.lowerBound([last.rank, last.id], true)
    }
  } else {
    const index = posts.index(category ? 'category' : 'recent')
    if (category) bound = IDBKeyRange.bound([category, ...(start ?? [])], [category, []], !!start)
    const size = Object.keys(filter).length ? Math.max(36, limit + 1) : limit + 1
    while (items.length <= limit) {
      signal?.throwIfAborted()
      const batch = await index.getAll(bound, size)
      for (const p of batch) {
        if (match(p, filter)) items.push(p)
        if (items.length > limit) break
      }
      if (batch.length < size) break
      const last = batch.at(-1)!
      const key = [-Date.parse(last.saved), last.id]
      bound = category
        ? IDBKeyRange.bound([category, ...key], [category, []], true)
        : IDBKeyRange.lowerBound(key, true)
    }
  }
  const more = items.length > limit
  if (more) items.pop()
  const last = items.at(-1)
  return { items, next: more && last ? ([last.saved, last.id] as Cursor) : undefined }
}
