import { useEffect, useState, useSyncExternalStore } from 'react'
import { Download, X } from 'lucide-react'
import { useCore } from '../app/session'
import type { Source } from '../data/db'
import type { Asset, Post } from '../domain/model'
import { Dialog } from '../ui/common'

type State = 'waiting' | 'loading' | 'done' | 'exists' | 'space' | 'cancelled' | 'gone' | 'network'
type Report = Record<string, { state: State; done: number; total: number; audio?: boolean }>
/** Di atas ukuran ini pengguna diminta memastikan dulu, supaya kuota tidak habis tanpa sengaja. */
const heavy = 100 * 1024 * 1024
export const bytes = (n: number) =>
  (n >= 2 ** 30 ? n / 2 ** 30 : n / 2 ** 20).toLocaleString('id-ID', { maximumFractionDigits: 1 }) +
  (n >= 2 ** 30 ? ' GB' : ' MB')

/** Satu ringkasan untuk semua unduhan yang baru selesai. */
export function summary(list: { state: State; audio?: boolean }[]) {
  const n = (s: State) => list.filter((i) => i.state === s).length
  const many = (count: number, text: string) => (list.length > 1 ? count + ' ' + text : '')
  const place = list.every((i) => i.audio) ? 'folder Musik, RaFeeds' : 'Galeri, album RaFeeds'
  if (n('space')) return 'Ruang penyimpanan HP tidak cukup.'
  if (n('network'))
    return many(n('network'), 'unduhan gagal.') || 'Unduhan gagal. Periksa jaringan lalu coba lagi.'
  if (n('gone'))
    return many(n('gone'), 'file sudah tidak ada di Drive.') || 'File ini sudah tidak ada di Drive.'
  if (n('done')) return (many(n('done'), 'media tersimpan di ') || 'Tersimpan di ') + place + '.'
  if (n('exists')) return 'Sudah ada di ' + place + '.'
  return 'Unduhan dibatalkan.'
}
type Progress = { left: number; done: number; total: number }
/** Unduhan yang sedang berjalan, untuk ditampilkan saat tombol Unduh diketuk lagi. */
let progress: Progress | undefined
const listeners = new Set<() => void>()
function show(next?: Progress) {
  progress = next
  listeners.forEach((f) => f())
}
const useProgress = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    () => progress,
  )
let watching = false
const finished: { state: State; audio?: boolean }[] = []
async function watch(notify: (s: string) => void) {
  if (watching) return
  watching = true
  try {
    for (;;) {
      const res = await fetch('/save/state', { cache: 'no-store' })
      if (!res.ok) return
      const all = Object.values((await res.json()) as Report),
        open = all.filter((i) => i.state === 'waiting' || i.state === 'loading')
      finished.push(...all.filter((i) => !open.includes(i)))
      if (open.length) {
        const sum = (k: 'done' | 'total') => open.reduce((n, i) => n + i[k], 0)
        show({ left: open.length, done: sum('done'), total: sum('total') })
        await new Promise((done) => setTimeout(done, 700))
        continue
      }
      if (finished.length) notify(summary(finished.splice(0)))
      return
    }
  } catch {
    // Halaman sedang ditutup. Unduhannya tetap berjalan dan melapor lewat notifikasi.
  } finally {
    watching = false
    show()
  }
}
async function save(source: Source, assets: Asset[], notify: (s: string) => void) {
  if (source.direct) {
    for (const a of assets) {
      const res = await fetch('/save/start?id=' + encodeURIComponent(a.id), { cache: 'no-store' })
      const { result } = (await res.json()) as { result: string }
      if (result === 'permission') return notify('Izinkan akses penyimpanan, lalu ketuk Unduh lagi.')
    }
    notify(assets.length > 1 ? 'Mengunduh ' + assets.length + ' media…' : 'Mengunduh…')
    return watch(notify)
  }
  for (const a of assets) {
    const lease = a.local ? undefined : await source.open(a, source.signal),
      link = document.createElement('a')
    link.href = a.local ?? lease!.src
    link.download = await source.fileName(a)
    link.click()
    if (lease) setTimeout(lease.dispose, 10000)
  }
  notify('Unduhan dimulai.')
}
export function useSave() {
  const { source, notify } = useCore()
  return (assets: Asset[]) =>
    void save(source, assets, notify).catch((e) =>
      notify(!source.direct && e instanceof Error ? e.message : 'Unduhan belum bisa dimulai. Coba lagi.'),
    )
}
/** Unduhan yang berjalan, dengan tombol batal. Tidak semua HP menampilkan tombol di notifikasinya. */
function Running() {
  const { source, notify } = useCore(),
    now = useProgress()
  useEffect(() => {
    if (source.direct) void watch(notify)
  }, [source, notify])
  if (!now) return null
  const percent = now.total ? Math.floor((now.done * 100) / now.total) : 0
  return (
    <div className="saving">
      <p role="status">
        Mengunduh{now.left > 1 ? ' ' + now.left + ' media' : ''} · {percent}%
        {now.total ? ' dari ' + bytes(now.total) : ''}
      </p>
      <progress aria-label="Kemajuan unduhan" max={100} value={percent} />
      <button className="action" onClick={() => void fetch('/save/cancel', { cache: 'no-store' })}>
        <X size={18} />
        Batalkan unduhan
      </button>
    </div>
  )
}
/** `a` adalah media yang sedang dilihat. Kosong bila seluruh album tampil sekaligus. */
export function SaveButton({ p, a }: { p: Post; a?: Asset }) {
  const start = useSave(),
    [ask, setAsk] = useState(false),
    size = (list: Asset[]) => list.reduce((n, i) => n + (Number(i.size) || 0), 0),
    one = a ?? (p.assets.length === 1 ? p.assets[0] : undefined),
    total = size(p.assets)
  const go = (list: Asset[]) => {
    setAsk(false)
    start(list)
  }
  const label = (list: Asset[]) => (size(list) ? ' · ' + bytes(size(list)) : '')
  return (
    <>
      <button
        className="icon"
        aria-label="Unduh"
        onClick={() => {
          if (!progress && one && p.assets.length === 1 && total < heavy) start([one])
          else setAsk(true)
        }}
      >
        <Download />
      </button>
      {ask && (
        <Dialog title="Unduh ke perangkat" close={() => setAsk(false)}>
          <Running />
          {one && (
            <button className="action" onClick={() => go([one])}>
              <Download size={18} />
              {p.assets.length > 1 ? 'Yang sedang dilihat' : 'Unduh'}
              {label([one])}
            </button>
          )}
          {p.assets.length > 1 && (
            <button className="action" onClick={() => go(p.assets)}>
              <Download size={18} />
              Semua {p.assets.length} media{label(p.assets)}
            </button>
          )}
          {!one && <p>Untuk mengunduh satu saja, buka dulu foto atau videonya.</p>}
          {total >= heavy && <p>File ini besar. Sebaiknya pakai Wi-Fi.</p>}
        </Dialog>
      )}
    </>
  )
}
