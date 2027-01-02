import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Bookmark, ExternalLink, Heart, Maximize2, UserRound, Volume2, VolumeX } from 'lucide-react'
import { dateLabel, fmt, matroska, mediaRatio, video, type Post } from '../domain/model'
import { useCore, useMark } from '../app/session'
import { Avatar, PlatformLabel } from '../ui/common'
import { Picture } from '../ui/media'
import { useMkvSurface } from '../ui/mkv'
import { setMuted, useMuted } from '../ui/focus'
import { useOverlay } from '../ui/overlay'
import { reduced } from '../ui/swipe'
import { Inline, target, type Reel } from './feed'
import { SaveButton } from './save'
const holdFor = 380,
  drift = 8
/** Tahan sebuah kotak di grid untuk membuka pratinjaunya. Ketukan biasa dan guliran tidak berubah. */
export function useHold(ref: RefObject<HTMLElement | null>, open: (id: string) => void) {
  const latest = useRef(open)
  latest.current = open
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let timer = 0,
      x = 0,
      y = 0,
      held = false,
      touch = false
    const cancel = () => clearTimeout(timer)
    const down = (e: PointerEvent) => {
      cancel()
      held = false
      touch = e.pointerType !== 'mouse'
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-tile]')?.dataset.tile
      if (!id || !e.isPrimary || e.button) return
      x = e.clientX
      y = e.clientY
      timer = window.setTimeout(() => {
        held = true
        latest.current(id)
      }, holdFor)
    }
    const move = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - x, e.clientY - y) > drift) cancel()
    }
    // Jari yang diangkat setelah menahan tidak ikut membuka postingannya.
    const click = (e: MouseEvent) => {
      if (!held) return
      held = false
      e.preventDefault()
      e.stopPropagation()
    }
    const menu = (e: Event) => {
      if (touch || held) e.preventDefault()
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', cancel)
    el.addEventListener('pointercancel', cancel)
    el.addEventListener('click', click, true)
    el.addEventListener('contextmenu', menu)
    return () => {
      cancel()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', cancel)
      el.removeEventListener('pointercancel', cancel)
      el.removeEventListener('click', click, true)
      el.removeEventListener('contextmenu', menu)
    }
  }, [ref])
}
/** Pratinjau yang muncul saat postingan ditahan. */
export function Peek({ p, reel, close }: { p: Post; reel?: Reel; close: () => void }) {
  const { mark, notify, prefs, source } = useCore(),
    m = useMark(p.id),
    leave = useOverlay(close),
    root = useRef<HTMLDivElement>(null),
    media = useRef<HTMLDivElement>(null),
    armed = useRef(false),
    clock = useRef(0),
    muted = useMuted(),
    [at, setAt] = useState(0),
    [left, setLeft] = useState<number>(),
    [measured, setMeasured] = useState<{ key: string; ratio: number }>(),
    a = p.assets[at],
    len = p.assets.length,
    assetKey = a.id + ':' + a.version
  const tick = useCallback((sec: number) => setLeft((prev) => (prev === sec ? prev : sec)), [])
  useEffect(() => root.current!.focus({ preventScroll: true }), [])
  // Web dengan Drive harus mengunduh seluruh file dulu, jadi di sana cukup gambarnya.
  const nativePreview =
    !!source.mkvSurface &&
    (a.mime === matroska || (p.channel.platform === 'youtube' && a.mime === 'video/mp4'))
  const plays = !prefs.saver && !reduced() && (!!a.local || !!source.direct)
  const hasSurface = plays && nativePreview
  const mkv = useMkvSurface(a, media, { enabled: hasSurface, muted, peek: true, fill: video(a) })
  const total = hasSurface ? mkv.state?.duration || a.duration : a.duration
  const remaining =
    hasSurface && total && (mkv.state?.time ?? 0) > 0
      ? Math.max(0, Math.floor(total - mkv.state!.time))
      : !hasSurface && plays && video(a) && left !== undefined
        ? left
        : total
  const durationLabel = remaining !== undefined && (remaining > 0 || left !== undefined || !!total) ? fmt(remaining) : undefined
  const badge =
    len > 1
      ? `${at + 1}/${len}` + (video(a) && durationLabel ? ' · ' + durationLabel : '')
      : durationLabel
  const mkvRatio =
    mkv.state?.width && mkv.state?.height ? mkv.state.width / mkv.state.height : undefined
  const ratio =
    a.width && a.height
      ? a.width / a.height
      : mkvRatio ?? (measured?.key === assetKey ? measured.ratio : mediaRatio(p, a, 1))
  const recordRatio = (item: Post['assets'][number], next: number) => {
    if (item.width && item.height) return
    const key = item.id + ':' + item.version
    setMeasured((prev) =>
      prev?.key === key && Math.abs(prev.ratio - next) < 0.01 ? prev : { key, ratio: next },
    )
  }
  const open = () => {
    const time = clock.current > 0.5 ? clock.current : undefined
    if (video(a)) setMuted(false)
    if (at) mark(p.id, { slide: at })
    if (a.mime === matroska && source.mkvSurface) {
      leave(p.kind === 'story' ? target(p) : '/lihat/' + p.id, { id: p.id, slide: at, reel })
    } else leave(target(p, reel), { id: p.id, time, reel, slide: at })
  }
  const toggle = (key: 'favorite' | 'saved', on: string, off: string) => {
    mark(p.id, { [key]: !m?.[key] })
    notify(m?.[key] ? off : on)
    leave()
  }
  return createPortal(
    <div
      ref={root}
      className="peek"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau postingan"
      tabIndex={-1}
      onPointerDown={() => (armed.current = true)}
      onClickCapture={(e) => {
        // Klik dari jari yang tadi menahan kotak tidak dihitung.
        if (e.detail && !armed.current) e.stopPropagation()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) leave()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') leave()
      }}
    >
      <section className={'peekCard' + (hasSurface ? ' peekNative' : '')}>
        <div className="author">
          <Avatar c={p.channel} />
          <span>
            <b>{p.channel.name}</b>
            <small>
              {p.channel.platform !== 'youtube' && '@' + p.channel.handle + ' · '}
              <PlatformLabel platform={p.channel.platform} /> · {dateLabel(p)}
              {hasSurface && badge && ' · ' + badge}
            </small>
          </span>
        </div>
        <div ref={media} className="peekMedia" style={{ aspectRatio: Math.min(2.4, Math.max(0.75, ratio)) }}>
          <div
            className="slides"
            onScroll={(e) => {
              const n = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth)
              if (n !== at && p.assets[n]) {
                clock.current = 0
                setLeft(undefined)
                setAt(n)
              }
            }}
          >
            {p.assets.map((item, n) => (
              <div className="slide" key={item.id} inert={n !== at}>
                <button className="mediaBtn" aria-label="Buka postingan" onClick={open}>
                  {Math.abs(n - at) < 2 && (
                    <Picture
                      post={p}
                      index={n}
                      tile={video(item)}
                      eager
                      onRatio={n === at ? (next) => recordRatio(item, next) : undefined}
                    />
                  )}
                  {n === at && plays && !nativePreview && video(item) && (
                    <Inline
                      a={item}
                      clock={clock}
                      filled={() => {}}
                      onRatio={(next) => recordRatio(item, next)}
                      onProgress={tick}
                    />
                  )}
                </button>
              </div>
            ))}
          </div>
          {!hasSurface && badge && <span className="badge">{badge}</span>}
          {plays && !nativePreview && video(a) && (
            <button
              className="sound"
              aria-label={muted ? 'Aktifkan suara' : 'Bisukan'}
              onClick={() => setMuted(!muted)}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          )}
        </div>
        {p.caption && <p className="line-clamp-2">{p.caption}</p>}
      </section>
      <div className="peekMenu">
        <button
          aria-pressed={!!m?.favorite}
          onClick={() => toggle('favorite', 'Ditambahkan ke favorit', 'Dihapus dari favorit')}
        >
          {m?.favorite ? 'Hapus dari favorit' : 'Favorit'}
          <Heart />
        </button>
        <button
          aria-pressed={!!m?.saved}
          onClick={() => toggle('saved', 'Disimpan', 'Dihapus dari tersimpan')}
        >
          {m?.saved ? 'Hapus dari tersimpan' : 'Simpan'}
          <Bookmark />
        </button>
        <SaveButton p={p} a={a} closePreview={leave} />
        {hasSurface && video(a) && (
          <button onClick={() => setMuted(!muted)}>
            {muted ? 'Aktifkan suara' : 'Bisukan'}
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
        )}
        <button onClick={() => leave('/kreator/' + p.channel.id)}>
          Lihat profil
          <UserRound />
        </button>
        <button onClick={open} aria-label={video(a) ? 'Buka video' : undefined}>
          Buka
          <Maximize2 />
        </button>
        {a.link && (
          <a href={a.link} target="_blank" rel="noopener noreferrer">
            Buka di Drive
            <ExternalLink />
          </a>
        )}
      </div>
    </div>,
    document.body,
  )
}
