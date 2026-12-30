import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, Download, Play } from 'lucide-react'
import { useCore } from '../app/session'
import type { Source } from '../data/db'
import { audio, video, type Asset, type Post } from '../domain/model'
import { Dialog } from '../ui/common'
import { Picture } from '../ui/media'
import { useOverlay } from '../ui/overlay'

type State = 'waiting' | 'loading' | 'done' | 'exists' | 'space' | 'cancelled' | 'gone' | 'network'
type Report = Record<string, { state: State; done: number; total: number; audio?: boolean }>
/** Di atas ukuran ini pengguna diminta memastikan dulu, supaya kuota tidak habis tanpa sengaja. */
const heavy = 100 * 1024 * 1024
export const bytes = (n: number) => {
  const unit = n >= 2 ** 30 ? 3 : n >= 2 ** 20 ? 2 : n >= 1024 ? 1 : 0
  return (
    (n / 1024 ** unit).toLocaleString('id-ID', { maximumFractionDigits: 1 }) +
    [' B', ' KB', ' MB', ' GB'][unit]
  )
}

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
      const res = await fetch('/save/start?id=' + encodeURIComponent(a.id), {
        cache: 'no-store',
        signal: source.signal,
      })
      if (!res.ok) throw Error()
      const { result } = (await res.json()) as { result: string }
      if (result === 'permission') return notify('Izinkan akses penyimpanan, lalu ketuk Unduh lagi.')
      if (result !== 'started') throw Error()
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
function useSave() {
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
      <button onClick={() => void fetch('/save/cancel', { cache: 'no-store' })}>Hentikan unduhan</button>
    </div>
  )
}
/** Ikat pilihan ke ID file agar slide tidak bergeser saat isi album diperbarui. */
function SaveDialog({ p, initial, close }: { p: Post; initial: string; close: () => void }) {
  const start = useSave(),
    choice = useRef<Asset[]>(undefined),
    back = useOverlay(() => {
      close()
      // WebKit dapat membatalkan navigasi Kembali jika tautan unduh dibuka bersamaan.
      if (choice.current) start(choice.current)
    }, 'download'),
    [selected, select] = useState(initial),
    [expanded, expand] = useState(false),
    toggle = useRef<HTMLButtonElement>(null),
    strip = useRef<HTMLDivElement>(null),
    index = p.assets.findIndex((item) => item.id === selected),
    one = p.assets[index],
    total = p.assets.reduce((sum, item) => sum + (Number(item.size) || 0), 0),
    multiple = p.assets.length > 1
  useEffect(() => {
    strip.current
      ?.querySelector('[aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [index, expanded])
  const go = (list: Asset[]) => {
    if (choice.current) return
    choice.current = list
    back()
  }
  const size = (n: number) => (n > 0 ? ' · ' + bytes(n) : '')
  return createPortal(
    <Dialog variant="alert" title="Unduh ke perangkat" close={() => back()}>
      {multiple && one && (
        <button
          className="savePicker"
          ref={toggle}
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          Slide {index + 1} dari {p.assets.length} · {audio(one) ? 'Audio' : video(one) ? 'Video' : 'Foto'}
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      )}
      {!one && <p role="status">Slide ini sudah tidak tersedia. Pilih slide lain.</p>}
      {((multiple && expanded) || !one) && (
        <div className="saveSlides" role="group" aria-label="Pilih slide" ref={strip}>
          {p.assets.map((item, n) => (
            <button
              key={item.id}
              aria-label={'Pilih slide ' + (n + 1)}
              aria-pressed={n === index}
              onClick={() => {
                select(item.id)
                expand(false)
                toggle.current?.focus({ preventScroll: true })
              }}
            >
              <Picture post={p} index={n} tile />
              <span className="slideNumber">{n + 1}</span>
              {video(item) && !audio(item) && <Play size={14} fill="currentColor" />}
            </button>
          ))}
        </div>
      )}
      {total >= heavy && <p>Ukuran unduhan besar. Sebaiknya pakai Wi-Fi.</p>}
      <Running />
      {one && (
        <button onClick={() => go([one])}>
          {multiple ? 'Slide ini' : 'Unduh'}
          {size(Number(one.size))}
        </button>
      )}
      {multiple && (
        <button onClick={() => go(p.assets)}>
          Semua slide{p.assets.every((item) => item.size) && size(total)}
        </button>
      )}
    </Dialog>,
    document.body,
  )
}
export function SaveButton({ p, a, closePreview }: { p: Post; a: Asset; closePreview?: () => void }) {
  const start = useSave(),
    [ask, setAsk] = useState<string>()
  return (
    <>
      <button
        className={closePreview ? undefined : 'icon'}
        aria-label="Unduh"
        aria-haspopup={p.assets.length > 1 ? 'dialog' : undefined}
        onClick={() => {
          if (!progress && p.assets.length === 1 && Number(a.size ?? 0) < heavy) {
            start([a])
            closePreview?.()
          } else setAsk(a.id)
        }}
      >
        {closePreview && 'Unduh'}
        <Download />
      </button>
      {ask && <SaveDialog p={p} initial={ask} close={() => setAsk(undefined)} />}
    </>
  )
}
