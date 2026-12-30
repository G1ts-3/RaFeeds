import { useEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Bookmark, Download, ExternalLink, Heart, Maximize2, UserRound, Volume2, VolumeX } from 'lucide-react'
import { dateLabel, fmt, platforms, video, type Post } from '../domain/model'
import { useCore, useMark } from '../app/session'
import { Avatar } from '../ui/common'
import { Picture } from '../ui/media'
import { setMuted, useMuted } from '../ui/focus'
import { useOverlay } from '../ui/overlay'
import { reduced } from '../ui/swipe'
import { Inline, target, type Reel } from './feed'
import { useSave } from './save'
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
    save = useSave(),
    leave = useOverlay(close),
    root = useRef<HTMLDivElement>(null),
    armed = useRef(false),
    clock = useRef(0),
    muted = useMuted(),
    [at, setAt] = useState(0),
    a = p.assets[at],
    len = p.assets.length
  useEffect(() => root.current!.focus({ preventScroll: true }), [])
  // Web dengan Drive harus mengunduh seluruh file dulu, jadi di sana cukup gambarnya.
  const plays = !prefs.saver && !reduced() && (!!a.local || !!source.direct)
  const ratio = a.width && a.height ? a.width / a.height : 1
  const open = () => {
    const time = clock.current > 0.5 ? clock.current : undefined
    if (video(a)) setMuted(false)
    if (at) mark(p.id, { slide: at })
    leave(target(p, reel), { id: p.id, time, reel })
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
      <section className="peekCard">
        <div className="author">
          <Avatar c={p.channel} />
          <span>
            <b>{p.channel.name}</b>
            <small>
              @{p.channel.handle} · {platforms[p.channel.platform]} · {dateLabel(p)}
            </small>
          </span>
        </div>
        <div className="peekMedia" style={{ aspectRatio: Math.min(1.8, Math.max(0.75, ratio)) }}>
          <div
            className="slides"
            onScroll={(e) => {
              const n = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth)
              if (n !== at && p.assets[n]) {
                clock.current = 0
                setAt(n)
              }
            }}
          >
            {p.assets.map((item, n) => (
              <div className="slide" key={item.id} inert={n !== at}>
                <button className="mediaBtn" aria-label="Buka postingan" onClick={open}>
                  {Math.abs(n - at) < 2 && <Picture post={p} index={n} tile={video(item)} eager />}
                  {n === at && plays && video(item) && <Inline a={item} clock={clock} filled={() => {}} />}
                </button>
              </div>
            ))}
          </div>
          {len > 1 ? (
            <span className="badge">
              {at + 1}/{len}
            </span>
          ) : (
            a.duration && <span className="badge">{fmt(a.duration)}</span>
          )}
          {plays && video(a) && (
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
        <button
          onClick={() => {
            save([a])
            leave()
          }}
        >
          Unduh
          <Download />
        </button>
        <button onClick={() => leave('/kreator/' + p.channel.id)}>
          Lihat profil
          <UserRound />
        </button>
        <button onClick={open}>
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
