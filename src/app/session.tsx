import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  defaults,
  mergeMarks,
  type Filter,
  type Marks,
  type Mark,
  type Prefs,
  type Post,
  type Channel,
} from '../domain/model'
import {
  getMarks,
  movedIds,
  matchingIds,
  page,
  postsByIds,
  type Source,
  type Cursor,
  type SyncResult,
} from '../data/db'
import brand from './brand.json'
import { Store, usePick } from './store'
import { shuffle } from '../features/queue'
import { collectFaces, savedFaces, type Faces } from '../data/faces'
export const appName = import.meta.env.VITE_APP_NAME || brand.name
export const isDrive = (s: Source) => s.scope.accountKey !== 'demo'
type SessionProps = {
  source: Source
  leave: (erase: boolean, reason?: 'expired' | 'switch') => void
  notify: (s: string) => void
  children: ReactNode
}
function useArchive({ source, leave, notify }: SessionProps) {
  const [prefs, setPrefs] = useState(defaults),
    [marks] = useState(() => new Store<Marks>({})),
    [channels, setChannels] = useState<Channel[]>([])
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(''),
    [refreshing, setRefreshing] = useState(false),
    [version, setVersion] = useState(0),
    [status, setStatus] = useState<Pick<SyncResult, 'limited' | 'missing' | 'review'>>()
  const syncing = useRef<Promise<void> | null>(null),
    automatic = useRef<AbortController | null>(null),
    last = useRef(0),
    retry = useRef(0),
    memory = useRef(new Map<string, unknown>())
  const db = source.db
  const [mix, setMix] = useState({ feed: 0, lead: [] as string[], explore: 0, fresh: [] as string[] })
  const [order, setOrder] = useState<Order>('acak')
  const isEmpty = useRef(true)
  isEmpty.current = !channels.length
  const failure = useCallback(
    () => notify('Data lokal belum tersimpan. Periksa ruang penyimpanan.'),
    [notify],
  )
  // Tanda yang dibuat selagi arsip dibaca ulang. Tanpa ini hasil bacaan yang lebih lama menimpanya di layar.
  const [moved] = useState(() => new Map<string, string>()),
    writing = useRef(new Set<Promise<unknown>>()),
    edits = useRef<Set<string>[]>([])
  const recall = useCallback(async () => {
    const during = new Set<string>()
    edits.current.push(during)
    try {
      await Promise.allSettled([...writing.current])
      const [local, ids] = await Promise.all([getMarks(db), movedIds(db)])
      return () => {
        moved.clear()
        ids.forEach((to, from) => moved.set(from, to))
        const now = { ...local }
        for (const id of during) if (marks.value[id]) now[id] = marks.value[id]
        // Ditandai tepat sebelum perpindahan ID diketahui: ikut dipindah, di layar dan di penyimpanan.
        ids.forEach((to, from) => {
          if (!now[from]) return
          now[to] = mergeMarks([now[to] ?? {}, now[from]])
          delete now[from]
          const tx = db.transaction('marks', 'readwrite')
          void tx.store.put(now[to], to)
          void tx.store.delete(from)
          tx.done.catch(failure)
        })
        marks.set(now)
        edits.current = edits.current.filter((e) => e !== during)
      }
    } catch (e) {
      edits.current = edits.current.filter((x) => x !== during)
      throw e
    }
  }, [db, marks, moved, failure])
  const refresh = useCallback(async () => {
    const [saved, apply, creators] = await Promise.all([
      db.get('prefs', 'settings'),
      recall(),
      db.getAll('channels'),
    ])
    if (source.signal.aborted) return
    setPrefs(saved ?? defaults)
    apply()
    setChannels(creators)
    setReady(true)
    setVersion((v) => v + 1)
  }, [source, db, recall])
  useEffect(() => {
    refresh().catch(() => {
      setReady(true)
      failure()
    })
  }, [refresh, failure])
  const mark = useCallback(
    (shown: string, change: Mark) => {
      if (source.signal.aborted) return
      const id = moved.get(shown) ?? shown,
        prev = marks.value[id],
        next = { ...prev, ...change }
      if (change.favorite) next.favoriteAt = Date.now()
      if (change.saved) next.savedAt = Date.now()
      edits.current.forEach((e) => e.add(id))
      marks.set({ ...marks.value, [id]: next })
      const job = db
        .put('marks', next, id)
        .catch(() => {
          if (marks.value[id] === next) marks.set({ ...marks.value, [id]: prev })
          failure()
        })
        .finally(() => writing.current.delete(job))
      writing.current.add(job)
    },
    [db, failure, source, marks, moved],
  )
  const [saving, pending] = useState(false)
  const settings = (patch: Partial<Prefs>) => {
    pending(true)
    const next = { ...prefs, ...patch }
    setPrefs(next)
    db.put('prefs', next, 'settings')
      .catch(() => {
        setPrefs(prefs)
        failure()
      })
      .finally(() => pending(false))
  }
  const clearHistory = async () => {
    const tx = db.transaction('marks', 'readwrite')
    for (const [id, m] of Object.entries(marks.value))
      void tx.store.put({ ...m, seen: undefined, progress: undefined }, id)
    try {
      await tx.done
      await refresh()
      notify('Riwayat dihapus.')
    } catch {
      failure()
    }
  }
  const runSync = useCallback(
    async (manual: boolean, rebuild: boolean, task?: AbortSignal) => {
      if (!navigator.onLine && isDrive(source)) {
        notify('Kamu sedang offline.')
        return
      }
      // Pemeriksaan otomatis berjalan diam-diam bila arsip sudah tampil.
      const empty = isEmpty.current
      const quiet = !manual && (!empty || last.current > 0)
      if (!quiet) setBusy('Memeriksa pembaruan…')
      try {
        const result = await source.sync(
          (total) => {
            if (!quiet) setBusy('Menyusun arsip · ' + total + ' file ditemukan')
          },
          rebuild,
          task,
        )
        if (source.signal.aborted) return
        retry.current = 0
        const { limited, missing, review } = result
        setStatus((old) =>
          old && old.missing === missing && old.limited === limited && old.review === review
            ? old
            : { limited, missing, review },
        )
        if (result.changed || result.replaced || manual || !isDrive(source)) {
          await refresh()
          if (source.signal.aborted) return
          if (empty || rebuild || result.replaced) setMix((m) => ({ ...m, fresh: [] }))
          else if (result.addedFeed?.length || result.removed?.length) {
            const removed = new Set(result.removed)
            setMix((m) => ({
              ...m,
              fresh: [...new Set([...(result.addedFeed ?? []), ...m.fresh.filter((id) => !removed.has(id))])],
            }))
          }
        }
        if (manual)
          notify(
            result.missing
              ? 'Folder RaKeepsake belum ada di akun ini.'
              : result.limited
                ? 'Beberapa file belum bisa dibaca dengan izin sekarang.'
                : result.changed
                  ? 'Arsip diperbarui.'
                  : 'Arsip sudah mutakhir.',
          )
      } catch (e) {
        if (!source.signal.aborted && !task?.aborted) {
          retry.current = Math.min(300000, Math.max(30000, retry.current * 2))
          await refresh().catch(failure)
          if (!quiet) notify(e instanceof Error ? e.message : 'Gagal menyusun arsip.')
        }
      } finally {
        last.current = Date.now()
        setBusy('')
      }
    },
    [source, refresh, notify, failure],
  )
  const sync = useCallback(
    async (manual = true, rebuild = false) => {
      // Ketukan pengguna bisa datang saat pemeriksaan otomatis sedang menunggu Drive.
      if (syncing.current) {
        if (manual) setBusy('Menunggu pemeriksaan Drive…')
        await syncing.current
      }
      if (source.signal.aborted || (!manual && isDrive(source) && document.hidden)) return
      if (!syncing.current) {
        automatic.current = manual ? null : new AbortController()
        syncing.current = runSync(manual, rebuild, automatic.current?.signal).finally(() => {
          automatic.current = null
          syncing.current = null
        })
      }
      return syncing.current
    },
    [source, runSync],
  )
  useEffect(() => {
    if (!isDrive(source) || !ready) return
    let timer = 0,
      generation = 0
    const available = () => !source.signal.aborted && !document.hidden && navigator.onLine
    const remaining = () => last.current + Math.max(30000, retry.current) - Date.now()
    const resume = () => {
      clearTimeout(timer)
      const current = ++generation
      if (!available()) {
        automatic.current?.abort()
        return
      }
      const check = async (immediate = false) => {
        if (current !== generation || !available()) return
        if (immediate) await sync(false)
        else if (remaining() <= 0) await (syncing.current ?? sync(false))
        // Muat ulang dari menu juga memulai lagi hitungan 30 detik.
        if (current === generation && available()) timer = window.setTimeout(check, Math.max(0, remaining()))
      }
      timer = window.setTimeout(() => void check(true), 0)
    }
    resume()
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    window.addEventListener('offline', resume)
    return () => {
      generation++
      clearTimeout(timer)
      automatic.current?.abort()
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
      window.removeEventListener('offline', resume)
    }
  }, [source, ready, sync])
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const update = () =>
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute(
          'content',
          prefs.theme === 'Gelap' || (prefs.theme === 'Sistem' && mq.matches) ? brand.base : '#FFFFFF',
        )
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [prefs.theme])
  const [faces] = useState(() => new Store<Faces>({}))
  const social = !!source.direct && prefs.webFaces !== false
  const roster = useRef(channels)
  roster.current = channels
  useEffect(() => {
    if (!social) {
      faces.set({})
      return
    }
    const abort = new AbortController()
    savedFaces(abort.signal)
      .then((all) => faces.set(all))
      .catch(() => {})
    return () => abort.abort()
  }, [social, faces])
  const amount = channels.length
  useEffect(() => {
    if (!social || !amount || prefs.saver) return
    const abort = new AbortController()
    // Isi halaman didahulukan, foto profil menyusul.
    const timer = setTimeout(
      () =>
        void collectFaces(roster.current, abort.signal, (key, version) =>
          faces.set({ ...faces.value, [key]: version }),
        ),
      5000,
    )
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [social, amount, prefs.saver, faces])
  const memo = memory.current
  // Bagian yang jarang berubah dipisah, supaya puluhan kartu tidak ikut digambar ulang saat sinkronisasi.
  const core = useMemo(
    () => ({ source, leave, notify, prefs, marks, moved, mark, faces, memory: memo }),
    [source, leave, notify, prefs, marks, moved, mark, faces, memo],
  )
  return {
    core,
    ...core,
    settings,
    saving,
    channels,
    ready,
    busy,
    fresh: mix.fresh.length,
    refreshing,
    status,
    sync,
    refresh,
    version,
    mix,
    order,
    setOrder,
    /** Semua menu memeriksa sumber yang sama. Hanya Beranda dan Jelajah yang diacak. */
    renew: async (where?: 'feed' | 'explore') => {
      if (!where && !isDrive(source)) return
      if (where) window.scrollTo(0, 0)
      if (where === 'explore') setMix((m) => ({ ...m, explore: m.explore + 1 }))
      setRefreshing(true)
      try {
        await sync(false)
        if (where === 'feed' && !source.signal.aborted)
          setMix((m) => ({ ...m, feed: m.feed + 1, lead: m.fresh, fresh: [] }))
      } finally {
        setRefreshing(false)
      }
    },
    clearHistory,
    showNew: () => {
      // Yang baru tampil paling atas, sisanya diacak.
      setMix((m) => ({ ...m, feed: m.feed + 1, lead: m.fresh, fresh: [] }))
      window.scrollTo(0, 0)
    },
  }
}
const Core = createContext<ReturnType<typeof useArchive>['core'] | null>(null)
const Context = createContext<ReturnType<typeof useArchive> | null>(null)
export function Session(props: SessionProps) {
  const state = useArchive(props)
  return (
    <Core.Provider value={state.core}>
      <Context.Provider value={state}>
        {state.ready ? props.children : <div className="empty">Membuka arsip…</div>}
      </Context.Provider>
    </Core.Provider>
  )
}
export function useSession() {
  return useContext(Context)!
}
/** Untuk kartu dan media: tidak berubah saat sinkronisasi atau saat postingan lain ditandai. */
export function useCore() {
  return useContext(Core)!
}
export function useMark(id: string) {
  const { marks, moved } = useCore()
  return usePick(marks, (all) => all[moved.get(id) ?? id]) as Mark | undefined
}
export const useMarks = () => usePick(useCore().marks, (all) => all)
export const useFace = (key: string) => usePick(useCore().faces, (all) => all[key])
/** False untuk halaman menu yang terpasang tetapi tidak sedang dibuka. */
export const Live = createContext(true)
export const useLive = () => useContext(Live)
export function useRemember<T>(field: string, fallback: T) {
  const { memory } = useCore()
  const key = useLocation().key + ':' + field
  const [value, set] = useState<T>(() => (memory.has(key) ? (memory.get(key) as T) : fallback))
  return [
    value,
    (v: T) => {
      memory.set(key, v)
      set(v)
    },
  ] as const
}
export function useBack() {
  const nav = useNavigate()
  return useCallback(() => {
    if (window.history.state?.idx > 0) nav(-1)
    else nav('/', { replace: true })
  }, [nav])
}
export type Order = 'acak' | 'baru' | 'lama'
export type Mix = { order: Order; stamp: number; lead?: string[] }
const orders = new WeakMap<Source, Map<string, { version: number; job: Promise<string[]> }>>()
/** Urutan acak disimpan selama app terbuka, jadi kembali ke halaman tidak mengubah posisinya. */
function ordered(source: Source, filter: Filter, { order, stamp, lead = [] }: Mix, version: number) {
  const map = orders.get(source) ?? new Map<string, { version: number; job: Promise<string[]> }>()
  orders.set(source, map)
  const key = JSON.stringify([filter, order, stamp])
  const previous = map.get(key)
  if (previous?.version === version) return previous.job
  if (!previous && map.size >= 12) map.delete(map.keys().next().value!)
  const job = matchingIds(source.db, filter).then(async (ids) => {
    if (order === 'lama') return ids.reverse()
    const available = new Set(ids)
    const before = await previous?.job
    if (before?.length) {
      // Pertahankan posisi pembaca. Jelajah langsung menampilkan tambahan, Beranda menunggu tombol.
      const kept = before.filter((id) => available.delete(id))
      return filter.mode === 'feed' ? [...kept, ...available] : [...available, ...kept]
    }
    const first = Array.isArray(lead) ? lead.filter((id) => available.delete(id)) : []
    return [...first, ...shuffle([...available])]
  })
  job.catch(() => {
    if (map.get(key)?.job === job) map.delete(key)
  })
  map.set(key, { version, job })
  return job
}
async function mixed(source: Source, filter: Filter, mix: Mix, version: number, count: number) {
  const ids = await ordered(source, filter, mix, version)
  const next: Cursor | undefined = ids.length > count ? ['', ''] : undefined
  const kept = keep(source, version),
    want = ids.slice(0, count)
  const read = new Map(
    (
      await postsByIds(
        source.db,
        want.filter((id) => !kept.has(id)),
      )
    ).map((p) => [p.id, p]),
  )
  return { items: want.map((id) => kept.get(id) ?? read.get(id)).filter((p) => !!p), next }
}
const known = new WeakMap<Source, { version: number; posts: Map<string, Post> }>()
function keep(source: Source, version: number) {
  let kept = known.get(source)
  if (kept?.version !== version) known.set(source, (kept = { version, posts: new Map() }))
  return kept.posts
}
type Rows = { items: Post[]; next?: Cursor; loading: boolean }
const shelves = new WeakMap<Source, Map<string, { version: number; rows: Rows }>>()
const shelf = (source: Source) => {
  const map = shelves.get(source) ?? new Map<string, { version: number; rows: Rows }>()
  shelves.set(source, map)
  return map
}
const rowKey = (filter: Filter, mix?: Mix) => JSON.stringify([filter, mix ?? null])
/** Hasil terakhir disimpan supaya halaman yang dibuka lagi langsung berisi sejak gambar pertama. */
async function readRows(source: Source, key: string, version: number, count: number, signal: AbortSignal) {
  const [filter, mix] = JSON.parse(key) as [Filter, Mix | null]
  const found =
    mix && mix.order !== 'baru'
      ? await mixed(source, filter, mix, version, count)
      : await page(source.db, filter, undefined, count, signal)
  // Postingan yang sama memakai objek yang sama, jadi kartunya tidak digambar ulang saat daftar bertambah.
  const kept = keep(source, version)
  const items = found.items.map((p) => {
    const old = kept.get(p.id)
    if (!old) kept.set(p.id, p)
    return old ?? p
  })
  const rows: Rows = { ...found, items, loading: false },
    map = shelf(source),
    slot = key + count
  map.delete(slot)
  map.set(slot, { version, rows })
  if (map.size > 10) map.delete(map.keys().next().value!)
  return rows
}
/** Menyiapkan data halaman menu sebelum dibuka. */
export function warmRows(source: Source, version: number, pages: [Filter, number, Mix?][]) {
  for (const [filter, limit, mix] of pages) {
    const key = rowKey(filter, mix)
    if (shelf(source).get(key + limit)?.version !== version)
      void readRows(source, key, version, limit, source.signal).catch(() => {})
  }
}
export function useRows(filter: Filter, limit = 18, mix?: Mix) {
  const { source, version } = useSession(),
    key = rowKey(filter, mix)
  const [saved, save] = useRemember('pages-' + key, 1)
  const [state, set] = useState<Rows>(
    () => shelf(source).get(key + limit * saved)?.rows ?? { items: [], loading: true },
  )
  const [pos, setPos] = useState({ key, pages: saved })
  // Koleksi yang bertambah atau berkurang satu tetap sepanjang tadi, jadi posisi gulirnya tidak lompat.
  const pages = pos.key === key || filter.ids ? pos.pages : 1
  useEffect(() => {
    const ready = shelf(source).get(key + limit * pages)
    if (ready?.version === version) {
      set(ready.rows)
      return
    }
    const abort = new AbortController()
    set((s) => ({ ...s, loading: true }))
    readRows(source, key, version, limit * pages, abort.signal)
      .then((r) => {
        if (!abort.signal.aborted) startTransition(() => set(r))
      })
      .catch(() => {
        if (!abort.signal.aborted) set({ loading: false, items: [] })
      })
    return () => abort.abort()
  }, [source, version, key, pages, limit])
  // Halaman berikutnya disambung di bawah saat digulir.
  const next =
    state.next && !state.loading
      ? () => {
          save(pages + 1)
          setPos({ key, pages: pages + 1 })
        }
      : undefined
  return { ...state, next, count: limit * pages }
}
export function usePost(id?: string) {
  const { source, version } = useSession()
  // Postingan yang baru saja tampil di daftar langsung dipakai, tanpa menunggu pembacaan.
  const near = () =>
    id && known.get(source)?.version === version ? known.get(source)!.posts.get(id) : undefined
  const [state, set] = useState<{ post?: Post; loading: boolean }>(() => {
    const post = near()
    return { post, loading: !post }
  })
  const look = useRef(near)
  look.current = near
  useEffect(() => {
    let active = true
    const post = look.current()
    if (post) {
      set((old) => (old.post === post ? old : { post, loading: false }))
      return
    }
    async function load() {
      const key = id && (await source.db.get('sync', 'alias:' + id))
      const post = id ? await source.db.get('posts', typeof key === 'string' ? key : id) : undefined
      if (active) set({ post, loading: false })
    }
    load().catch(() => {
      if (active) set({ loading: false })
    })
    return () => {
      active = false
    }
  }, [id, source, version])
  return state
}
