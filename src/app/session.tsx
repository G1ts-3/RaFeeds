import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  defaults,
  type Filter,
  type Marks,
  type Mark,
  type Prefs,
  type Post,
  type Channel,
} from '../domain/model'
import { getMarks, page, type Source, type Cursor, type SyncResult } from '../data/db'
import brand from './brand.json'
export const appName = import.meta.env.VITE_APP_NAME || brand.name
export const isDrive = (s: Source) => s.scope.accountKey !== 'demo'
type SessionProps = {
  source: Source
  leave: (erase: boolean) => void
  notify: (s: string) => void
  children: ReactNode
}
function useArchive({ source, leave, notify }: SessionProps) {
  const [prefs, setPrefs] = useState(defaults),
    [marks, setMarks] = useState<Marks>({}),
    [channels, setChannels] = useState<Channel[]>([])
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(''),
    [fresh, setFresh] = useState(0),
    [version, setVersion] = useState(0),
    [status, setStatus] = useState<SyncResult>()
  const syncing = useRef(false),
    memory = useRef(new Map<string, unknown>())
  const db = source.db
  const failure = useCallback(
    () => notify('Data lokal belum tersimpan. Periksa ruang penyimpanan.'),
    [notify],
  )
  const refresh = useCallback(async () => {
    const [saved, local, creators] = await Promise.all([
      db.get('prefs', 'settings'),
      getMarks(db),
      db.getAll('channels'),
    ])
    if (source.signal.aborted) return
    setPrefs(saved ?? defaults)
    setMarks(local)
    setChannels(creators)
    setReady(true)
    setVersion((v) => v + 1)
  }, [source, db])
  useEffect(() => {
    refresh().catch(() => {
      setReady(true)
      failure()
    })
  }, [refresh, failure])
  const markRef = useRef(marks)
  markRef.current = marks
  const mark = useCallback(
    (id: string, change: Mark) => {
      if (source.signal.aborted) return
      const prev = markRef.current[id],
        next = { ...prev, ...change }
      markRef.current = { ...markRef.current, [id]: next }
      setMarks(markRef.current)
      db.put('marks', next, id).catch(() => {
        setMarks((old) => (old[id] === next ? { ...old, [id]: prev } : old))
        failure()
      })
    },
    [db, failure, source],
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
    for (const [id, m] of Object.entries(marks))
      void tx.store.put({ ...m, seen: undefined, progress: undefined }, id)
    try {
      await tx.done
      await refresh()
      notify('Riwayat dihapus.')
    } catch {
      failure()
    }
  }
  const sync = useCallback(
    async (manual = true, rebuild = false) => {
      if (syncing.current || source.signal.aborted) return
      if (!navigator.onLine && isDrive(source)) {
        notify('Kamu sedang offline.')
        return
      }
      syncing.current = true
      setBusy('Memeriksa pembaruan…')
      try {
        const result = await source.sync(
          (total) => setBusy('Menyusun arsip · ' + total + ' file ditemukan'),
          rebuild,
        )
        if (source.signal.aborted) return
        setStatus(result)
        if (result.added && location.pathname === '/' && channels.length > 0 && !result.limited)
          setFresh(result.added)
        else {
          if (!isDrive(source) || result.limited || result.added || manual || !channels.length)
            await refresh()
          if (manual)
            notify(
              result.limited
                ? 'Beberapa file belum bisa dibaca dengan izin sekarang.'
                : result.added
                  ? 'Arsip diperbarui.'
                  : 'Arsip sudah mutakhir.',
            )
        }
      } catch (e) {
        if (!source.signal.aborted) {
          await refresh().catch(failure)
          notify(e instanceof Error ? e.message : 'Gagal menyusun arsip.')
        }
      } finally {
        syncing.current = false
        setBusy('')
      }
    },
    [source, refresh, channels.length, notify, failure],
  )
  useEffect(() => {
    if (!isDrive(source) || !ready) return
    const check = () => {
      if (!document.hidden && navigator.onLine) void sync(false)
    }
    if ('roots' in source && Array.isArray((source as { roots?: string[] }).roots) && (source as { roots: string[] }).roots.length > 0) {
      check()
    }
    const timer = setInterval(check, 300000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('online', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('online', check)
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
  return {
    source,
    leave,
    notify,
    prefs,
    settings,
    saving,
    marks,
    mark,
    channels,
    ready,
    busy,
    fresh,
    status,
    sync,
    refresh,
    version,
    memory: memory.current,
    clearHistory,
    showNew: () => {
      setFresh(0)
      void refresh()
      window.scrollTo(0, 0)
    },
  }
}
const Context = createContext<ReturnType<typeof useArchive> | null>(null)
export function Session(props: SessionProps) {
  const state = useArchive(props)
  return (
    <Context.Provider value={state}>
      {state.ready ? props.children : <div className="empty">Membuka arsip…</div>}
    </Context.Provider>
  )
}
export function useSession() {
  return useContext(Context)!
}
export function useRemember<T>(field: string, fallback: T) {
  const { memory } = useSession()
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
export function useRows(filter: Filter, limit = 18) {
  const { source, version } = useSession(),
    key = JSON.stringify(filter)
  const [cursors, setCursors] = useRemember<Cursor[]>('page-' + key, [])
  const [state, set] = useState<{ items: Post[]; next?: Cursor; loading: boolean }>({
    items: [],
    loading: true,
  })
  const [pos, setPos] = useState({ key, stack: cursors })
  const stack = pos.key === key ? pos.stack : []
  const after = stack.at(-1)
  useEffect(() => {
    const abort = new AbortController()
    set((s) => ({ ...s, loading: true }))
    page(source.db, JSON.parse(key), after, limit, abort.signal)
      .then((r) => {
        if (!abort.signal.aborted) set({ ...r, loading: false })
      })
      .catch(() => {
        if (!abort.signal.aborted) set({ loading: false, items: [] })
      })
    return () => abort.abort()
  }, [source, version, key, after, limit])
  function move(stack: Cursor[]) {
    setCursors(stack)
    setPos({ key, stack })
    window.scrollTo(0, 0)
  }
  const next = state.next
  return {
    ...state,
    next: next ? () => move([...stack, next]) : undefined,
    prev: stack.length ? () => move(stack.slice(0, -1)) : undefined,
  }
}
export function usePost(id?: string) {
  const { source, version } = useSession()
  const [state, set] = useState<{ post?: Post; loading: boolean }>({ loading: true })
  useEffect(() => {
    let active = true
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
