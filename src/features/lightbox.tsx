import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { EyeOff, X } from 'lucide-react'
import { audio, resume, video, type Asset, type Post } from '../domain/model'
import { useCore } from '../app/session'
import { MediaError, Picture, useMedia } from '../ui/media'
import { useMkvSurface } from '../ui/mkv'
import { useMuted } from '../ui/focus'
import { playbackError } from '../media/stream'
import { playPause, Unclean, useJump } from '../ui/jump'
import { useOverlay } from '../ui/overlay'
import { Actions, Author } from './feed'
import { SaveButton } from './save'
function Clip({
  p,
  a,
  active,
  from,
  clean,
}: {
  p: Post
  a: Asset
  active: boolean
  from?: number
  clean: boolean
}) {
  const { marks, mark } = useCore(),
    ref = useRef<HTMLVideoElement>(null),
    surface = useRef<HTMLDivElement>(null),
    touched = useRef(0),
    muted = useMuted(),
    { src, error, nativeMkv } = useMedia(a, active),
    [failed, fail] = useState(''),
    [ready, show] = useState(false)
  const [at] = useState(() => from ?? (a === p.assets[0] ? resume(p, marks.value[p.id]) : 0))
  const [playing, play] = useState(true)
  const mkv = useMkvSurface(a, surface, { enabled: active && !!nativeMkv, from: at, muted, playing })
  const jump = useJump({
    duration: () => (nativeMkv ? mkv.state?.duration || a.duration || 0 : ref.current?.duration || 0),
    time: () => (nativeMkv ? mkv.state?.time ?? at : ref.current?.currentTime || 0),
    seek: (seconds) => {
      if (ref.current) ref.current.currentTime = seconds
      else if (nativeMkv) mkv.seek(seconds)
    },
  })
  useEffect(() => {
    const el = ref.current
    if (!el || a !== p.assets[0]) return
    const save = () => {
      if (!el.currentTime || !Number.isFinite(el.duration)) return
      const progress = {
        id: a.id,
        version: a.version,
        time: el.ended ? 0 : el.currentTime,
        duration: el.duration,
        updated: Date.now(),
      }
      mark(p.id, { progress })
    }
    el.addEventListener('pause', save)
    return () => {
      save()
      el.removeEventListener('pause', save)
    }
  }, [src, a, p, mark])
  const touch = jump.touch(() => play((s) => !s))
  if (nativeMkv && active)
    return mkv.state?.error ? (
      <MediaError a={a} error={mkv.state.error} />
    ) : (
      <>
        <div ref={surface} className="mkvLightboxWindow">
          <button
            className="touchPlane"
            aria-label={playing ? 'Jeda' : 'Putar'}
            onTouchStart={touch.onTouchStart}
            onTouchEnd={(e) => {
              touched.current = Date.now()
              touch.onTouchEnd(e)
            }}
            onClick={(e) => {
              if (e.detail === 0) play((s) => !s)
              else if (Date.now() - touched.current > 1000) jump.tap(e.clientX, () => play((s) => !s))
            }}
          />
        </div>
        {jump.mark}
      </>
    )
  if (error || failed) return <MediaError a={a} error={error || failed} />
  return (
    <>
      <Picture post={p} index={p.assets.indexOf(a)} tile eager />
      {active && src && (
        <video
          ref={ref}
          src={src}
          className={(ready ? 'shown' : '') + (audio(a) ? ' sound' : '')}
          controls={!clean}
          {...jump.touch(clean ? () => playPause(ref.current) : undefined)}
          playsInline
          autoPlay
          onLoadedMetadata={(e) => {
            if (at && at < e.currentTarget.duration) e.currentTarget.currentTime = at
          }}
          onLoadedData={() => show(true)}
          onError={(e) => fail(playbackError(e.currentTarget))}
        />
      )}
      {jump.mark}
    </>
  )
}
/** Media layar penuh di atas halaman. Geser samping untuk slide lain, tarik ke bawah untuk menutup. */
export function Lightbox({
  p,
  index,
  from,
  origin,
  close,
}: {
  p: Post
  index: number
  from?: number
  origin: string
  close: (index: number) => void
}) {
  const root = useRef<HTMLDivElement>(null),
    strip = useRef<HTMLDivElement>(null),
    [at, setAt] = useState(index),
    [clean, setClean] = useState(false),
    back = useOverlay(() => close(at))
  useLayoutEffect(() => {
    strip.current!.scrollLeft = index * strip.current!.clientWidth
    root.current!.focus({ preventScroll: true })
  }, [index])
  useEffect(() => {
    const el = root.current!,
      row = strip.current!
    let scale = 1,
      x = 0,
      y = 0,
      base = { scale: 1, x: 0, y: 0, dist: 0, cx: 0, cy: 0 },
      axis = '',
      dy = 0,
      stamp = 0,
      tap = 0,
      image: HTMLElement | null = null
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const apply = (smooth = false) => {
      if (!image) return
      const limitX = ((scale - 1) * innerWidth) / 2,
        limitY = ((scale - 1) * innerHeight) / 2
      x = Math.max(-limitX, Math.min(limitX, x))
      y = Math.max(-limitY, Math.min(limitY, y))
      image.style.transition = smooth ? 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
      image.style.transform = scale > 1 ? `translate(${x}px, ${y}px) scale(${scale})` : ''
      row.style.touchAction = row.style.overflowX = scale > 1 ? 'none' : ''
      if (scale > 1) row.style.overflowX = 'hidden'
    }
    const anchor = (t: TouchList) => {
      const two = t.length > 1
      base = {
        scale,
        x,
        y,
        dist: two ? dist(t) : 0,
        cx: two ? (t[0].clientX + t[1].clientX) / 2 : t[0].clientX,
        cy: two ? (t[0].clientY + t[1].clientY) / 2 : t[0].clientY,
      }
    }
    const start = (e: TouchEvent) => {
      const hit = (e.target as HTMLElement).closest<HTMLElement>('.zoom')
      if (scale === 1) image = hit
      axis = (e.target as HTMLElement).closest('button, a') ? 'skip' : ''
      dy = 0
      stamp = e.timeStamp
      anchor(e.touches)
    }
    const move = (e: TouchEvent) => {
      if (axis === 'skip') return
      const two = e.touches.length > 1
      if (two !== base.dist > 0) anchor(e.touches)
      if (image && (two || scale > 1)) {
        e.preventDefault()
        axis = 'zoom'
        const cx = two ? (e.touches[0].clientX + e.touches[1].clientX) / 2 : e.touches[0].clientX,
          cy = two ? (e.touches[0].clientY + e.touches[1].clientY) / 2 : e.touches[0].clientY
        if (two) scale = Math.max(1, Math.min(5, (base.scale * dist(e.touches)) / base.dist))
        x = base.x + cx - base.cx
        y = base.y + cy - base.cy
        apply()
        return
      }
      if (two) return
      const dx = e.touches[0].clientX - base.cx
      dy = e.touches[0].clientY - base.cy
      if (!axis && Math.max(Math.abs(dx), Math.abs(dy)) > 9) axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x'
      if (axis !== 'y') return
      if (e.cancelable) e.preventDefault()
      row.style.transition = 'none'
      row.style.transform = `translateY(${dy}px) scale(${1 - Math.min(0.12, Math.abs(dy) / 3000)})`
      el.style.setProperty('--veil', String(1 - Math.min(0.75, Math.abs(dy) / 480)))
    }
    const end = (e: TouchEvent) => {
      if (e.touches.length) return anchor(e.touches)
      if (axis === 'y') {
        const fast = Math.abs(dy) / Math.max(1, e.timeStamp - stamp) > 0.6
        if (Math.abs(dy) > 110 || (fast && Math.abs(dy) > 40)) return back()
        row.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)'
        row.style.transform = ''
        el.style.removeProperty('--veil')
      } else if (axis === '' && image && e.timeStamp - stamp < 260) {
        if (e.timeStamp - tap < 300) {
          const t = e.changedTouches[0]
          scale = scale > 1 ? 1 : 2.5
          x = scale > 1 ? (innerWidth / 2 - t.clientX) * 1.5 : 0
          y = scale > 1 ? (innerHeight / 2 - t.clientY) * 1.5 : 0
          apply(true)
          tap = 0
        } else tap = e.timeStamp
      } else if (axis === 'zoom' && scale < 1.05) {
        scale = 1
        apply(true)
      }
    }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [back])
  const go = (n: number) =>
    strip.current?.scrollTo({ left: n * strip.current.clientWidth, behavior: 'smooth' })
  return createPortal(
    <div
      ref={root}
      className={'lightbox' + (clean ? ' clean' : '')}
      role="dialog"
      aria-modal="true"
      aria-label="Media layar penuh"
      tabIndex={-1}
      style={{ transformOrigin: origin }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') back()
        if (e.key === 'ArrowRight') go(at + 1)
        if (e.key === 'ArrowLeft') go(at - 1)
      }}
    >
      <div
        ref={strip}
        className="slides"
        onScroll={(e) => {
          const n = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth)
          if (n !== at && p.assets[n]) setAt(n)
        }}
      >
        {p.assets.map((a, n) => (
          <div className="slide" key={a.id} inert={n !== at}>
            {Math.abs(n - at) > 1 ? null : video(a) ? (
              <Clip p={p} a={a} active={n === at} from={n === index ? from : undefined} clean={clean} />
            ) : (
              <div className="zoom">
                <Picture post={p} index={n} tile={p.assets.length > 1} eager />
                <Picture post={p} index={n} eager full />
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="lightTop">
        <button className="icon" aria-label="Tutup" onClick={() => back()}>
          <X />
        </button>
        {p.assets.length > 1 && (
          <span>
            {at + 1}/{p.assets.length}
          </span>
        )}
        {video(p.assets[at]) && (
          <div className="flex">
            {p.assets.length > 1 && <SaveButton p={p} a={p.assets[at]} />}
            <button className="icon" aria-label="Tampilan bersih" onClick={() => setClean(true)}>
              <EyeOff />
            </button>
          </div>
        )}
      </div>
      {clean && <Unclean close={() => setClean(false)} />}
      <div
        className="lightBottom"
        onClickCapture={(e) => {
          const link = (e.target as HTMLElement).closest('a')
          if (!link) return
          e.preventDefault()
          e.stopPropagation()
          back(link.getAttribute('href') ?? undefined)
        }}
      >
        <Author p={p} />
        <Actions p={p} a={p.assets[at]} />
      </div>
    </div>,
    document.body,
  )
}
