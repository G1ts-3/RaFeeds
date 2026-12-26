import { useCallback, useEffect, useRef, useState, type RefObject, type TouchEvent } from 'react'
import { ChevronsLeft, ChevronsRight, Eye } from 'lucide-react'
import { useOverlay } from './overlay'
const step = 5
/** Jeda antar ketukan. Sesudah lompatan pertama, ketukan berikutnya boleh sedikit lebih lambat. */
const quick = 280,
  relaxed = 600
/** Ketuk dua kali di sisi kiri atau kanan video untuk mundur atau maju 5 detik. Ketukan lanjutan menambah lompatan. */
export function useJump(video: RefObject<HTMLVideoElement | null>) {
  const [hint, show] = useState<{ side: number; total: number; n: number }>()
  const last = useRef({ at: 0, side: 0, total: 0 }),
    timer = useRef(0),
    gone = useRef(0),
    began = useRef([0, 0, 0])
  /** Membatalkan ketukan tunggal yang masih menunggu. */
  const cancel = useCallback(() => {
    clearTimeout(timer.current)
    last.current = { at: 0, side: 0, total: 0 }
  }, [])
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      clearTimeout(gone.current)
    },
    [],
  )
  /** Mengembalikan true bila ketukan ini melompat. Ketukan tunggal dijalankan setelah pasti tidak ada yang kedua. */
  const tap = useCallback(
    (x: number, single?: () => void) => {
      const side = x < innerWidth / 2 ? -1 : 1,
        now = performance.now(),
        old = last.current,
        v = video.current
      clearTimeout(timer.current)
      if (v && v.duration > 0 && side === old.side && now - old.at < (old.total ? relaxed : quick)) {
        const total = old.total + step
        last.current = { at: now, side, total }
        v.currentTime = Math.max(0, Math.min(v.duration - 0.2, v.currentTime + side * step))
        show((h) => ({ side, total, n: (h?.n ?? 0) + 1 }))
        clearTimeout(gone.current)
        gone.current = window.setTimeout(() => show(undefined), 650)
        return true
      }
      last.current = { at: now, side, total: 0 }
      if (single) timer.current = window.setTimeout(single, quick)
      return false
    },
    [video],
  )
  /** Untuk video dengan kontrol bawaan: tombol putar di tengah dan bilah di bawah tetap milik browser. */
  const touch = (single?: () => void) => ({
    onTouchStart: (e: TouchEvent) => {
      began.current =
        e.touches.length > 1 ? [0, 0, 0] : [e.touches[0].clientX, e.touches[0].clientY, Date.now()]
    },
    onTouchEnd: (e: TouchEvent<HTMLElement>) => {
      const [x, y, at] = began.current,
        t = e.changedTouches[0],
        box = e.currentTarget.getBoundingClientRect()
      if (Date.now() - at > 320 || Math.hypot(t.clientX - x, t.clientY - y) > 10) return
      if (!single && (Math.abs(x - innerWidth / 2) < 48 || y > box.bottom - 84)) return
      if ((tap(x, single) || single) && e.cancelable) e.preventDefault()
    },
  })
  const mark = hint && (
    <span key={hint.n} className={'jump ' + (hint.side < 0 ? 'back' : 'ahead')} role="status">
      {hint.side < 0 ? <ChevronsLeft /> : <ChevronsRight />}
      {hint.total} detik
    </span>
  )
  return { tap, cancel, touch, mark }
}
export function Unclean({ close }: { close: () => void }) {
  return (
    <button className="unclean icon" aria-label="Tampilkan tombol" onClick={close}>
      <Eye />
    </button>
  )
}
/** Tampilan bersih. Tombol kembali HP menutupnya lebih dulu sebelum meninggalkan pemutar. */
export function Clean({ close }: { close: () => void }) {
  const back = useOverlay(close)
  return <Unclean close={() => back()} />
}
export const playPause = (v: HTMLVideoElement | null) => {
  if (v?.paused) void v.play().catch(() => {})
  else v?.pause()
}
