import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  type ReactNode,
  type RefObject,
  type TouchEvent,
} from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import {
  ArrowLeft,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Minimize,
  Maximize,
  RectangleHorizontal,
  RectangleVertical,
  EyeOff,
  X,
} from 'lucide-react'
import {
  audio,
  dateLabel,
  day,
  fmt,
  channelLabel,
  mediaRatio,
  profileKey,
  resume,
  video,
  type Asset,
  type Mark,
  type Post,
} from '../domain/model'
import { useCore, useLive, useMark, usePost, useSession, useBack, useRows, useRemember } from '../app/session'
import { Avatar, Empty, Header, Dialog, PlatformLabel, RefreshButton } from '../ui/common'
import { clipIds } from '../data/db'
import { Picture, useMedia, MediaError } from '../ui/media'
import { useMkvSurface } from '../ui/mkv'
import { playbackError } from '../media/stream'
import { Actions, Author, inReel, storyLimit, type Reel } from './feed'
import { Lightbox } from './lightbox'
import { nextQueue, prepare, shuffle } from './queue'
import { setMuted, useMuted } from '../ui/focus'
import { reduced as calm, sideDrag, Track, useArrived } from '../ui/swipe'
import { Clean, playPause, useJump } from '../ui/jump'
import { turn, turnable, useFlat, useUpright } from '../ui/turn'
/** Album di slide yang sedang tampil. Deck menggesernya mengikuti jari. */
type Album = { el: HTMLElement; at: number; count: number; go: (n: number) => void }
function useSeen(p: Post, active = true) {
  const { mark } = useSession()
  useEffect(() => {
    if (active) mark(p.id, { seen: Date.now() })
  }, [mark, p.id, active])
}
/** Menyimpan posisi rekaman panjang, supaya bisa dilanjutkan dari pemutar mana pun. */
function keepProgress(el: HTMLVideoElement, p: Post, a: Asset, mark: (id: string, change: Mark) => void) {
  const save = () => {
    if (!el.currentTime || !Number.isFinite(el.duration)) return
    mark(p.id, {
      progress: {
        id: a.id,
        version: a.version,
        time: el.ended ? 0 : el.currentTime,
        duration: el.duration,
        updated: Date.now(),
      },
    })
  }
  const timer = setInterval(() => {
    if (!el.paused) save()
  }, 10000)
  const events = ['pause', 'seeked', 'ended']
  window.addEventListener('pagehide', save)
  events.forEach((e) => el.addEventListener(e, save))
  return () => {
    clearInterval(timer)
    save()
    window.removeEventListener('pagehide', save)
    events.forEach((e) => el.removeEventListener(e, save))
  }
}
function Live({ p, from }: { p: Post; from?: number }) {
  const { mark, prefs } = useCore(),
    m = useMark(p.id),
    ref = useRef<HTMLVideoElement>(null),
    a = p.assets[Math.min(m?.slide ?? 0, p.assets.length - 1)]
  // Membuka halaman ini sudah berarti ingin menonton, kecuali mode hemat data.
  const [start, setStart] = useState(!prefs.saver),
    [at] = useState(() => from ?? resume(p, m))
  const { src, error } = useMedia(a, start)
  const [failed, setFailed] = useState(''),
    [clean, setClean] = useState(false),
    jump = useJump(ref)
  useSeen(p)
  useEffect(() => {
    const el = ref.current
    if (!el || !src) return
    const hide = () => {
      if (document.hidden) el.pause()
    }
    const done = keepProgress(el, p, a, mark)
    document.addEventListener('visibilitychange', hide)
    return () => {
      done()
      el.pause()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [a, p, mark, src])
  const [offset, setOffset] = useState(prefs.saver ? 0 : at)
  function play(time: number) {
    setOffset(time)
    setStart(true)
  }
  return (
    <div className={'liveView' + (clean ? ' clean' : '')}>
      <Header title={p.kind === 'live' ? 'Live Replay' : 'Video'} back>
        <RefreshButton />
      </Header>
      <div className="liveMedia">
        {error || failed ? (
          <MediaError a={a} error={error || failed} />
        ) : src ? (
          <video
            ref={ref}
            playsInline
            controls={!clean}
            {...jump.touch(clean ? () => playPause(ref.current) : undefined)}
            src={src}
            poster={a.local ? a.preview : undefined}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget
              if (offset && el.duration > offset) el.currentTime = offset
              void el.play().catch(() => {})
            }}
            onError={(e) => setFailed(playbackError(e.currentTarget))}
          />
        ) : (
          <>
            <Picture post={p} tile />
            <div className="liveControls">
              {start ? (
                <span>Memuat…</span>
              ) : (
                <>
                  <button className="primary" onClick={() => play(at)}>
                    <Play size={19} fill="currentColor" />
                    {at ? 'Lanjut ' + fmt(at) : 'Putar'}
                  </button>
                  {at > 0 && (
                    <button className="action" onClick={() => play(0)}>
                      Dari awal
                    </button>
                  )}
                </>
              )}
            </div>
          </>
        )}
        {jump.mark}
        {clean && <Clean close={() => setClean(false)} />}
      </div>
      <div className="sheet">
        <Author p={p} />
        <h2>{p.caption}</h2>
        {a.duration && <small>{fmt(a.duration)}</small>}
        {start && at > 0 && (
          <button
            className="action"
            onClick={() => {
              if (ref.current) ref.current.currentTime = 0
              setOffset(0)
            }}
          >
            Dari awal
          </button>
        )}
        {src && !error && !failed && (
          <button className="action" onClick={() => setClean(true)}>
            <EyeOff size={18} />
            Tampilan bersih
          </button>
        )}
        <Actions p={p} a={a} />
      </div>
    </div>
  )
}
function Slide({
  p,
  active,
  filled,
  from = 0,
  begin = 0,
  story,
  next,
  prev,
  hasPrev,
  muted,
  setMuted,
  index,
  count,
  title,
  own,
  album,
  tidy,
  fill,
  setFill,
}: {
  p: Post
  /** Menyembunyikan tombol dan keterangan. */
  tidy: () => void
  /** Video memenuhi layar dengan tepi terpotong. */
  fill: boolean
  setFill: (v: boolean) => void
  title?: string
  /** Dibuka dari profil pemilik postingan ini. */
  own?: boolean
  album?: RefObject<Album | undefined>
  active: boolean
  filled: () => void
  from?: number
  /** Isi album yang dibuka pertama. */
  begin?: number
  story: boolean
  next: () => void
  prev: () => void
  hasPrev: boolean
  muted: boolean
  setMuted: (v: boolean) => void
  index: number
  count: number
}) {
  const { prefs, notify, mark, marks } = useCore(),
    [at, setAt] = useState(begin),
    len = story ? 1 : p.assets.length,
    n = Math.min(at, len - 1),
    a = p.assets[n],
    replay = p.kind === 'live' || a.longForm,
    isVideo = video(a),
    back = useBack(),
    live = useLive(),
    flat = useFlat(),
    [zoom, setZoom] = useState<string>(),
    strip = useRef<HTMLDivElement>(null)
  const reduced = calm()
  const [requested, request] = useState(!prefs.saver && !reduced),
    [paused, pause] = useState(!requested)
  useEffect(() => {
    if (live) return
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      const stop = prefs.saver || mq.matches
      request(!stop)
      pause(stop)
    }
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [live, prefs.saver])
  const [held, hold] = useState(false),
    [hidden, hide] = useState(document.hidden)
  const [caption, expand] = useState(false),
    [time, seek] = useState(0),
    [duration, setDuration] = useState(a.duration || 6)
  const [failed, fail] = useState(''),
    [buffer, buffering] = useState(false)
  const [visible, reveal] = useState(false)
  // Pemutar baru dinyalakan setelah halaman selesai bergeser. Pratinjaunya sudah tampil lebih dulu.
  const arrived = useArrived(live)
  const { src, error, nativeMkv } = useMedia(isVideo ? a : undefined, requested && active && arrived)
  const el = useRef<HTMLVideoElement>(null),
    surface = useRef<HTMLDivElement>(null),
    start = useRef([0, 0, 0]),
    playing = active && live && !paused && !held && !hidden && !caption
  const mkv = useMkvSurface(a, surface, {
    enabled: !!nativeMkv && active && live && arrived && requested,
    playing,
    muted,
    visible: !caption && !zoom,
    fill: !story && fill,
    from: (n === begin && from) || (replay ? resume(p, marks.value[p.id]) : 0),
  })
  const position = mkv.state?.time ?? time
  const runtime = mkv.state?.duration || duration
  const nativeError = mkv.state?.error
  const ended = mkv.state?.ended
  const { tap, cancel, mark: jumped } = useJump({
    duration: () => (nativeMkv ? mkv.state?.duration || a.duration || 0 : el.current?.duration || 0),
    time: () => (nativeMkv ? position : el.current?.currentTime || 0),
    seek: (seconds) => {
      if (el.current) el.current.currentTime = seconds
      else if (nativeMkv) mkv.seek(seconds)
      seek(seconds)
    },
  })
  const [mkvShown, showMkv] = useState(false)
  useEffect(() => {
    showMkv(false)
  }, [p.id, a.id, nativeMkv])
  useEffect(() => {
    if (mkv.state?.ready || (mkv.state?.time ?? 0) > 0) showMkv(true)
  }, [mkv.state?.ready, mkv.state?.time])
  useEffect(() => {
    if (active && ended && !reduced) next()
  }, [active, ended, reduced, next])
  const change = useCallback(
    (to: number) => {
      if (to < 0 || to >= len) return
      setAt(to)
      if (to === n) return
      reveal(false)
      seek(0)
      fail('')
      buffering(false)
      setDuration(p.assets[to].duration || 6)
    },
    [len, n, p.assets],
  )
  useLayoutEffect(() => {
    if (!album || !active) return
    album.current = len > 1 ? { el: strip.current!, at: n, count: len, go: change } : undefined
  }, [album, active, len, n, change])
  const toggle = () => {
    request(true)
    pause(!paused)
  }
  useSeen(p, active && arrived)
  // Slide yang ditinggalkan kembali ke awal, siap dibuka lagi.
  useEffect(() => {
    if (active) return
    cancel()
    setAt(begin)
    reveal(false)
    seek(0)
    fail('')
    buffering(false)
    expand(false)
    pause(prefs.saver || reduced)
  }, [active, prefs.saver, reduced, cancel, begin])
  // Video berikutnya disiapkan setelah yang sekarang cukup terisi, supaya tidak berebut jaringan.
  const told = useRef(false)
  useEffect(() => {
    if (!active) told.current = false
    else if (!isVideo) filled()
  }, [active, isVideo, filled])
  function progress(v: HTMLVideoElement) {
    const end = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0
    if (told.current || !v.duration || end < Math.min(v.duration - 0.5, v.currentTime + 4)) return
    told.current = true
    filled()
  }
  useEffect(() => {
    const change = () => hide(document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  useEffect(() => {
    const v = el.current
    if (!v || !src) return
    let valid = true
    if (playing)
      void v.play().catch(() => {
        if (valid) pause(true)
      })
    else v.pause()
    return () => {
      valid = false
      v.pause()
    }
  }, [src, playing])
  useEffect(() => {
    const v = el.current
    if (replay && v && src) return keepProgress(v, p, a, mark)
  }, [replay, src, p, a, mark])
  useEffect(() => {
    if (!story || !playing || isVideo || reduced) return
    let last = performance.now()
    const t = setInterval(() => {
      const now = performance.now(),
        elapsed = now - last
      last = now
      seek((s) => s + elapsed / 1000)
    }, 80)
    return () => clearInterval(t)
  }, [playing, story, isVideo, reduced])
  useEffect(() => {
    if (active && !isVideo && time >= 6 && !reduced) next()
  }, [active, isVideo, time, next, reduced])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !active ||
        !live ||
        caption ||
        e.target instanceof HTMLInputElement ||
        document.querySelector('dialog[open], .lightbox')
      )
        return
      if (len > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault()
        change(n + (e.key === 'ArrowRight' ? 1 : -1))
        return
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault()
        next()
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault()
        if (hasPrev) prev()
      }
      if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        request(true)
        pause((s) => !s)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [active, live, caption, hasPrev, next, prev, change, len, n])
  function finish(e: TouchEvent) {
    hold(false)
    const [x, y, stamp] = start.current
    const dx = e.changedTouches[0].clientX - x,
      dy = e.changedTouches[0].clientY - y
    start.current[2] = Date.now()
    // Geseran ditangani Deck. Di sini hanya ketukan.
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 10 && Date.now() - stamp < 320) {
      if (!story) press(x, y)
      else if (x < innerWidth / 2 && hasPrev) prev()
      else next()
    }
  }
  // Dari profil, tautan ke profil yang sama cukup kembali.
  function profile(e: { preventDefault: () => void }) {
    if (!own) return
    e.preventDefault()
    back()
  }
  /** Ketukan pada video menjeda, dua ketukan melompat, ketukan pada foto membukanya untuk diperbesar. */
  function press(x: number, y: number) {
    if (isVideo) tap(x, toggle)
    else setZoom((x || innerWidth / 2) + 'px ' + (y || innerHeight / 2) + 'px')
  }
  const label = paused ? 'Putar' : 'Jeda'
  // Seluruh gambar terlihat. Memenuhi layar dengan memotong tepi hanya bila diminta.
  const fitted = story || !fill || !isVideo
  return (
    <>
      <div
        className={
          'stage' + (fitted ? ' fitted' : '') + (nativeMkv ? ' mkvStage' + (mkvShown ? ' ready' : '') : '')
        }
        style={{ aspectRatio: mediaRatio(p, a, 9 / 16) }}
      >
        <div className="stageMedia">
          {error || failed || nativeError ? (
            <MediaError a={a} error={error || failed || nativeError || ''} />
          ) : (
            <>
              <div
                ref={strip}
                className="album"
                style={{ transform: 'translate3d(calc(' + -n * 100 + '% + 0px), 0, 0)' }}
              >
                {p.assets.slice(0, len).map((item, k) =>
                  Math.abs(k - n) > 1 ? null : (
                    <div key={item.id} className="leaf" style={{ left: k * 100 + '%' }}>
                      <Picture post={p} index={k} tile eager />
                      {active && arrived && !video(item) && <Picture post={p} index={k} eager full />}
                    </div>
                  ),
                )}
              </div>
              {nativeMkv && <div ref={surface} className="mkvStageWindow" aria-hidden="true" />}
              {active && isVideo && src && (
                <video
                  ref={el}
                  src={src}
                  poster={a.local ? a.preview : undefined}
                  playsInline
                  muted={muted}
                  loop={!story && !a.longForm}
                  className={(visible ? 'shown' : '') + (audio(a) ? ' sound' : '')}
                  onLoadedData={() => reveal(true)}
                  onTimeUpdate={(e) => {
                    seek(e.currentTarget.currentTime)
                    progress(e.currentTarget)
                  }}
                  onLoadedMetadata={(e) => {
                    setDuration(e.currentTarget.duration)
                    const start = (n === begin && from) || (replay ? resume(p, marks.value[p.id]) : 0)
                    if (start && start < e.currentTarget.duration) e.currentTarget.currentTime = start
                  }}
                  onProgress={(e) => progress(e.currentTarget)}
                  onWaiting={() => buffering(true)}
                  onPlaying={() => buffering(false)}
                  onEnded={() => {
                    if (!reduced) next()
                    else pause(true)
                  }}
                  onError={(e) => fail(playbackError(e.currentTarget))}
                />
              )}
              <button
                className="touchPlane"
                aria-label={story ? 'Story berikutnya' : isVideo ? label : 'Perbesar foto'}
                onClick={(e) => {
                  if (
                    e.detail === 0 ||
                    (Date.now() - start.current[2] > 1000 && !story) ||
                    (story && Date.now() - start.current[2] < 320 && start.current[1] === 0)
                  ) {
                    if (story) {
                      if (e.clientX < innerWidth / 2 && hasPrev) prev()
                      else next()
                    } else if (isVideo && e.detail === 0) toggle()
                    else press(e.clientX, e.clientY)
                  }
                }}
                onMouseDown={() => {
                  if (story) {
                    start.current[2] = Date.now()
                    hold(true)
                  }
                }}
                onMouseLeave={() => hold(false)}
                onMouseUp={() => hold(false)}
                onTouchStart={(e) => {
                  start.current = [e.touches[0].clientX, e.touches[0].clientY || 1, Date.now()]
                  if (story) hold(true)
                }}
                onTouchEnd={finish}
                onTouchCancel={() => hold(false)}
              />
              {!nativeMkv && active && (isVideo || story) && (paused || buffer) && (
                <button className="playBadge" aria-label={label} onClick={toggle}>
                  {paused ? <Play fill="white" /> : '…'}
                </button>
              )}
              {active && jumped}
            </>
          )}
        </div>
        <div className="viewerTop">
          {story && (
            <div className="segments">
              {Array.from({ length: count }, (_, i) => (
                <i key={i}>
                  <span
                    style={{ width: (i < index ? 100 : i === index ? (time / duration) * 100 : 0) + '%' }}
                  />
                </i>
              ))}
            </div>
          )}
          <div className="flex items-center gap-2">
            <button className="icon" aria-label={story ? 'Tutup' : 'Kembali'} onClick={back}>
              {story ? <X /> : <ArrowLeft />}
            </button>
            {story ? <Author p={p} /> : <h2>{title ?? 'Video'}</h2>}
            {story ? (
              <button className="icon ml-auto" aria-label={label} onClick={toggle}>
                {paused ? <Play /> : <Pause />}
              </button>
            ) : (
              <div className="flex ml-auto">
                {active && !title && <RefreshButton />}
                <button className="icon" aria-label="Tampilan bersih" onClick={tidy}>
                  <EyeOff />
                </button>
                {turnable && (
                  <button
                    className="icon"
                    aria-label={flat ? 'Layar tegak' : 'Layar mendatar'}
                    onClick={() =>
                      void turn(flat ? 'portrait' : 'landscape').catch(() =>
                        notify('Layar belum bisa diputar di perangkat ini.'),
                      )
                    }
                  >
                    {flat ? <RectangleVertical /> : <RectangleHorizontal />}
                  </button>
                )}
                {isVideo && (
                  <button
                    className="icon"
                    aria-label={fill ? 'Pas di layar' : 'Penuhi layar'}
                    onClick={() => setFill(!fill)}
                  >
                    {fill ? <Minimize /> : <Maximize />}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="viewerBottom">
          <div className="copy">
            {len > 1 && (
              <span className="count">
                {n + 1}/{len}
              </span>
            )}
            <Link to={'/kreator/' + p.channel.id} onClick={profile}>
              <b>{channelLabel(p.channel)}</b>
            </Link>
            <small>
              {p.kind === 'live' ? 'Live Replay · ' : ''}
              <PlatformLabel platform={p.channel.platform} /> · {dateLabel(p)}
              {(replay || nativeMkv) && ' · ' + fmt(position) + ' / ' + fmt(runtime)}
            </small>
            {p.caption.length > 86 ? (
              <button onClick={() => expand(true)}>{p.caption.slice(0, 75)}… Selengkapnya</button>
            ) : (
              <p>{p.caption}</p>
            )}
          </div>
          <div className="sideActions">
            <Link to={'/kreator/' + p.channel.id} aria-label="Profil" onClick={profile}>
              <Avatar c={p.channel} />
            </Link>
            <Actions p={p} a={a} />
            {nativeMkv && !nativeError && (
              <button className="icon" aria-label={label} onClick={toggle}>
                {paused ? <Play /> : <Pause />}
              </button>
            )}
            {!failed && !nativeError && isVideo && (
              <button
                className="icon"
                aria-label={muted ? 'Aktifkan suara' : 'Bisukan'}
                onClick={() => setMuted(!muted)}
              >
                {muted ? <VolumeX /> : <Volume2 />}
              </button>
            )}
          </div>
          {!failed && !nativeError && isVideo && (src || mkv.state?.duration) && (
            <input
              aria-label="Posisi video"
              className="seek"
              type="range"
              min="0"
              max={runtime}
              step=".05"
              value={position}
              onChange={(e) => {
                if (el.current) el.current.currentTime = e.target.valueAsNumber
                else if (nativeMkv) mkv.seek(e.target.valueAsNumber)
                seek(e.target.valueAsNumber)
              }}
            />
          )}
        </div>
      </div>
      {zoom && (
        <Lightbox
          p={p}
          index={n}
          origin={zoom}
          close={(to) => {
            setZoom(undefined)
            change(to)
          }}
        />
      )}
      {caption && (
        <Dialog title={p.channel.name} close={() => expand(false)}>
          <p>{p.caption}</p>
        </Dialog>
      )}
    </>
  )
}
/** Menggeser album di dalam satu postingan. */
function leaf(a?: Album) {
  const put = (dx: number) => 'translate3d(calc(' + -(a?.at ?? 0) * 100 + '% + ' + dx + 'px), 0, 0)'
  const to = (dx: number) => a!.at + (dx < 0 ? 1 : -1),
    free = (dx: number) => !!a && to(dx) >= 0 && to(dx) < a.count
  return {
    move(dx: number) {
      if (!a) return
      a.el.style.transition = 'none'
      a.el.style.transform = put(free(dx) ? dx : dx * 0.25)
    },
    end(dx: number, speed: number) {
      if (!a) return
      a.el.style.transition = ''
      a.el.style.transform = put(0)
      if (free(dx) && (Math.abs(dx) > innerWidth * 0.2 || (Math.abs(speed) > 0.35 && speed * dx > 0)))
        a.go(to(dx))
    },
  }
}
/** Tumpukan slide yang mengikuti jari. Hanya slide aktif dan tetangganya yang terpasang. */
function Deck({
  story,
  count,
  index,
  select,
  leave,
  render,
  album,
  clean,
  children,
}: {
  story: boolean
  clean: boolean
  children?: ReactNode
  album?: RefObject<Album | undefined>
  count: number
  index: number
  select: (i: number) => void
  leave: () => void
  render: (i: number, active: boolean) => ReactNode
}) {
  const nav = useNavigate(),
    root = useRef<HTMLDivElement>(null),
    track = useRef<HTMLDivElement>(null),
    touch = useRef<Track | null>(null),
    side = useRef<Pick<ReturnType<typeof sideDrag>, 'move' | 'end'> | null>(null),
    wheel = useRef(0),
    navigated = useRef<boolean | undefined>(undefined)
  const axis = story ? 'X' : 'Y'
  const { renew } = useSession()
  // Tanpa ini Chrome menganggap layar masih meluncur setelah geseran cepat dan menelan ketukan berikutnya.
  useEffect(() => {
    const el = root.current!
    const keep = (e: globalThis.TouchEvent) => {
      if (e.cancelable && !(e.target as HTMLElement).closest('input')) e.preventDefault()
    }
    el.addEventListener('touchmove', keep, { passive: false })
    return () => el.removeEventListener('touchmove', keep)
  }, [])
  const at = (extra = 0) => 'translate' + axis + '(calc(' + -index * 100 + '% + ' + extra + 'px))'
  function end(e: TouchEvent) {
    const t = touch.current
    touch.current = null
    if (!t?.axis) return
    t.release(e.timeStamp)
    if (side.current) {
      side.current.end(t.dx, e.type === 'touchend' ? t.speed : 0)
      side.current = null
      return
    }
    const d = story ? t.dx : t.dy,
      size = story ? innerWidth : innerHeight,
      to = index + (d < 0 ? 1 : -1)
    track.current!.style.transition = ''
    track.current!.style.transform = at()
    if (t.axis !== axis.toLowerCase()) return
    if (!story && !album && !clean && index === 0 && d > 150 && e.type === 'touchend') void renew()
    if (Math.abs(d) < size * 0.16 && !(Math.abs(t.speed) > 0.35 && t.speed * d > 0)) return
    if (to >= 0 && to < count) select(to)
    else if (story) leave()
  }
  return (
    <div
      ref={root}
      className={'viewer ' + (story ? 'story' : '') + (clean ? 'clean' : '')}
      onWheel={(e) => {
        if (story || Math.abs(e.deltaY) < 30 || Date.now() - wheel.current < 450) return
        window.dispatchEvent(new CustomEvent('rafeeds:nav', { detail: { fold: e.deltaY > 0 } }))
        const to = index + Math.sign(e.deltaY)
        if (to < 0 || to >= count) return
        wheel.current = Date.now()
        select(to)
      }}
      onTouchStart={(e) => {
        navigated.current = undefined
        const target = e.target as HTMLElement
        touch.current =
          e.touches.length > 1 || target.closest('input, dialog')
            ? null
            : new Track(e.touches[0].clientX, e.touches[0].clientY)
      }}
      onTouchMove={(e) => {
        const t = touch.current
        if (!t) return
        t.move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp)
        if (!t.axis) return
        if (!story && t.axis === 'x') {
          // Tampilan bersih ditutup dulu sebelum pindah menu.
          if (clean && !album) return
          side.current ??= album ? leaf(album.current) : sideDrag('/video', (to) => nav(to))
          side.current.move(t.dx)
          return
        }
        if (t.axis !== axis.toLowerCase()) return
        const d = story ? t.dx : t.dy,
          to = index + (d < 0 ? 1 : -1)
        if (!story && Math.abs(d) > 20) {
          const fold = d < 0
          if (navigated.current !== fold) {
            navigated.current = fold
            window.dispatchEvent(new CustomEvent('rafeeds:nav', { detail: { fold } }))
          }
        }
        track.current!.style.transition = 'none'
        track.current!.style.transform = at(to >= 0 && to < count ? d : d * 0.25)
      }}
      onTouchEnd={end}
      onTouchCancel={end}
    >
      <div ref={track} className="track" style={{ transform: at() }}>
        {[index - 1, index, index + 1]
          .filter((i) => i >= 0 && i < count)
          .map((i) => (
            <div
              key={i}
              className={'panel' + (i === index ? ' on' : '')}
              inert={i !== index}
              style={{ [story ? 'left' : 'top']: i * 100 + '%' }}
            >
              {render(i, i === index)}
            </div>
          ))}
      </div>
      {children}
    </div>
  )
}
function Panel({
  id,
  active,
  skip,
  children,
}: {
  id: string
  active: boolean
  skip: () => void
  children: (p: Post) => ReactNode
}) {
  const { post, loading } = usePost(id)
  // Berkas yang hilang setelah sinkronisasi dilewati.
  useEffect(() => {
    if (active && !loading && !post) skip()
  }, [active, loading, post, skip])
  return post ? children(post) : null
}
type PlaylistProps = {
  ids: string[]
  title?: string
  own?: boolean
  days?: string[]
  story: boolean
  first?: number
  from?: number
  /** Banyaknya baris yang sudah dibaca. Satu halaman bisa saja tidak berisi video sama sekali. */
  loaded?: number
  /** Isi album yang diketuk pada postingan pertama. */
  slide?: number
  clips?: boolean
  more?: () => void
}
function Playlist(props: PlaylistProps) {
  const position = useRemember('index', props.first ?? 0)
  return <Queue {...props} position={position} />
}
function Queue({
  ids,
  story,
  first = 0,
  from = 0,
  days,
  more,
  loaded = 0,
  slide = 0,
  clips,
  title,
  own,
  position,
}: PlaylistProps & {
  position: readonly [number, (index: number) => void]
}) {
  const back = useBack(),
    [index, setIndex] = position,
    [clean, setClean] = useState(false),
    [fill, setFill] = useState(false),
    muted = useMuted()
  const select = useCallback(
    (i: number) => {
      if (i >= ids.length) {
        if (story) back()
        return
      }
      if (i < 0) return
      setIndex(i)
    },
    [ids.length, story, back, setIndex],
  )
  const album = useRef<Album>(undefined),
    load = useRef(more),
    live = useLive(),
    near = !!more && index >= ids.length - 3
  load.current = more
  // Lanjutan daftar disiapkan sebelum geseran mencapai ujungnya.
  useEffect(() => {
    if (near) load.current?.()
  }, [near, ids.length, loaded])
  useUpright(live && !story)
  const { source, prefs } = useSession()
  const filled = useCallback(() => {
    if (!prefs.saver) void prepare(source, ids.slice(index + 1, index + 3))
  }, [source, prefs.saver, ids, index])
  const next = useCallback(() => select(index + 1), [select, index]),
    prev = useCallback(() => select(index - 1), [select, index])
  return (
    <Deck
      story={story}
      count={ids.length}
      index={index}
      select={select}
      leave={back}
      album={title ? album : undefined}
      clean={clean}
      render={(i, active) => (
        <Panel key={ids[i]} id={ids[i]} active={active} skip={next}>
          {(p) => (
            <Slide
              p={p}
              active={active}
              filled={filled}
              from={i === first ? from : 0}
              begin={i === first ? slide : clips ? Math.max(0, p.assets.findIndex(video)) : 0}
              story={story}
              title={title}
              own={own}
              album={title ? album : undefined}
              muted={muted}
              setMuted={setMuted}
              tidy={() => setClean(true)}
              fill={fill}
              setFill={setFill}
              next={next}
              prev={prev}
              hasPrev={i > 0}
              index={days ? i - days.indexOf(days[i]) : i}
              count={days ? days.lastIndexOf(days[i]) - days.indexOf(days[i]) + 1 : ids.length}
            />
          )}
        </Panel>
      )}
    >
      {clean && <Clean close={() => setClean(false)} />}
    </Deck>
  )
}
const nothing = (back: () => void) => (
  <Empty>
    Belum ada video atau Story di sini.
    <RefreshButton />
    <button className="action" onClick={back}>
      Kembali
    </button>
  </Empty>
)
function Clips({ first, from }: { first?: string; from?: number }) {
  const { source, version, prefs } = useSession(),
    back = useBack(),
    live = useLive()
  // Tersimpan per kunjungan: kembali dari profil melanjutkan, membuka menu Video lagi mengacak ulang.
  const [ids, setIds] = useRemember<string[] | undefined>('queue', undefined)
  const position = useRemember('index', 0)
  const update = useEffectEvent((order: string[]) => {
    const [index, setIndex] = position
    if (!ids?.length) {
      const list = first && order.includes(first) ? [first, ...order.filter((id) => id !== first)] : order
      setIds(list)
      return
    }
    // Sisipkan video baru setelah yang sedang ditonton, tanpa mengacak video yang tersisa.
    const valid = new Set(order),
      known = new Set(ids)
    const added = order.filter((id) => !known.has(id))
    if (!added.length && valid.size === known.size) return
    const before = ids.slice(0, index).filter((id) => valid.has(id))
    const current = valid.has(ids[index]) ? [ids[index]] : []
    const after = ids.slice(index + 1).filter((id) => valid.has(id))
    const queue = [...before, ...current, ...added, ...after]
    setIndex(Math.max(0, Math.min(queue.length - 1, before.length)))
    setIds(queue)
  })
  const hasQueue = useEffectEvent(() => !!ids?.length)
  useEffect(() => {
    let liveTask = true
    const job = hasQueue() ? clipIds(source.db) : nextQueue(source, true)
    job
      .then((order) => {
        if (liveTask) update(order)
      })
      .catch(() => {
        if (liveTask && !hasQueue()) update([])
      })
    return () => {
      liveTask = false
    }
  }, [source, version, first])
  useEffect(() => {
    if (live && ids?.length && !prefs.saver) void prepare(source, ids.slice(0, 2)).catch(() => {})
  }, [live, ids, prefs.saver, source])
  const more = useCallback(() => {
    if (!ids || new Set(ids).size < 2) return
    setIds([...ids, ...shuffle([...new Set(ids)], ids.at(-1))])
  }, [ids, setIds])
  if (!ids) return <div className="viewer" />
  return ids.length ? (
    <Queue ids={ids} position={position} story={false} more={more} from={from} />
  ) : (
    nothing(back)
  )
}
/** Postingan satu profil atau hasil Jelajah, digulir seperti TikTok dengan urutan yang sama seperti di grid. */
function ReelPlayer({ id, reel, from, slide }: { id: string; reel?: Reel; from?: number; slide?: number }) {
  const back = useBack(),
    single = usePost(reel ? undefined : id),
    { channels, marks } = useSession(),
    // Album dilanjutkan dari isi yang terakhir dilihat.
    [begin] = useState(() => slide ?? marks.value[id]?.slide ?? 0),
    [size] = useState(reel?.count),
    owner = single.post?.channel.id,
    filter = reel?.filter ?? { channels: owner ? [owner] : [], type: '' }
  const rows = useRows(filter, size, reel?.mix)
  const clips = !!reel?.clips
  const found = useMemo(
    () => rows.items.filter((p) => inReel(p) && (!clips || p.assets.some(video))).map((p) => p.id),
    [rows.items, clips],
  )
  const [queue, setQueue] = useRemember<string[]>('queue', [])
  // Yang baru datang disambung di ujung, jadi posisi yang sedang ditonton tidak bergeser.
  const ids = useMemo(() => {
    const known = new Set(queue)
    return [...queue, ...found.filter((v) => !known.has(v))]
  }, [queue, found])
  const save = useRef(setQueue)
  save.current = setQueue
  useEffect(() => {
    if (ids.length > queue.length) save.current(ids)
  }, [ids, queue])
  const waits = rows.loading || (!reel && !owner)
  const list = !ids.length || !ids.includes(id) ? [id, ...ids] : ids
  if (!ids.includes(id) && (waits || !!rows.next)) {
    if (!waits) return <Fetch next={rows.next!} />
    if (!single.post && !reel && !single.loading) return nothing(back)
    return null
  }
  const name = reel?.title ?? channels.find((c) => c.id === filter.channels?.[0])?.name ?? 'Postingan'
  return (
    <Playlist
      ids={list}
      story={false}
      first={list.indexOf(id)}
      from={from}
      title={name}
      own={!reel?.title}
      more={rows.next}
      loaded={rows.items.length}
      slide={begin}
      clips={clips}
    />
  )
}
/** Postingan yang dituju ada di halaman daftar berikutnya. */
function Fetch({ next }: { next: () => void }) {
  const go = useRef(next)
  useEffect(() => go.current(), [])
  return null
}
function StoryPlayer({ id }: { id: string }) {
  const back = useBack(),
    { channels, prefs } = useSession(),
    single = usePost(id),
    owner = single.post && profileKey(single.post.channel, prefs.groups)
  const rows = useRows(
    {
      mode: 'stories',
      channels: owner ? channels.filter((c) => profileKey(c, prefs.groups) === owner).map((c) => c.id) : [],
    },
    storyLimit,
  )
  // Semua hari disambung dalam satu putaran, dari yang terlama. Garis di atas menghitung per hari.
  const list = useMemo(() => [...rows.items].reverse(), [rows.items]),
    ids = useMemo(() => list.map((p) => p.id), [list]),
    days = useMemo(() => list.map(day), [list])
  if (single.loading) return null
  if (single.post?.kind !== 'story') return nothing(back)
  if (!ids.includes(id)) return rows.loading ? null : <Playlist ids={[id]} story />
  return <Playlist ids={ids} first={ids.indexOf(id)} days={days} story />
}
function LivePlayer({ id, from }: { id: string; from?: number }) {
  const { post, loading } = usePost(id)
  const { source } = useCore()
  if (source.mkvSurface && post?.assets[0]?.mime === 'video/x-matroska')
    return <Navigate replace to={'/lihat/' + id} state={{ time: from }} />
  return post && post.assets.some(video) ? <Live p={post} from={from} /> : loading ? null : <Empty />
}
export default function Player({ kind, id = '' }: { kind: string; id?: string }) {
  const loc = useLocation()
  if (kind === 'live') return <LivePlayer id={id} from={loc.state?.time} />
  if (kind === 'story') return <StoryPlayer id={id} />
  if (kind === 'lihat')
    return <ReelPlayer id={id} reel={loc.state?.reel} from={loc.state?.time} slide={loc.state?.slide} />
  return <Clips first={id || loc.state?.id} from={loc.state?.time} />
}
