import { useEffect, useRef, useState, useCallback, type TouchEvent } from 'react'
import { Link, useLocation } from 'react-router'
import {
  ChevronUp,
  ChevronDown,
  ArrowLeft,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Minimize,
  Maximize,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { dateLabel, day, fmt, platforms, resume, video, type Post } from '../domain/model'
import { usePost, useSession, useBack, useRows, useRemember } from '../app/session'
import { Avatar, Empty, Header, Dialog } from '../ui/common'
import { Picture, useMedia, MediaError } from '../ui/media'
import { Actions, Author } from './feed'
function useSeen(p: Post) {
  const { mark } = useSession()
  useEffect(() => mark(p.id, { seen: Date.now() }), [mark, p.id])
}
function Live({ p }: { p: Post }) {
  const { marks, mark } = useSession(),
    ref = useRef<HTMLVideoElement>(null),
    a = p.assets[Math.min(marks[p.id]?.slide ?? 0, p.assets.length - 1)]
  const [start, setStart] = useState(false),
    [at] = useState(() => resume(p, marks[p.id]))
  const { src, error } = useMedia(a, start)
  const [failed, setFailed] = useState('')
  useSeen(p)
  useEffect(() => {
    const el = ref.current
    if (!el || !src) return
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
    const hide = () => {
      if (document.hidden) {
        el.pause()
        save()
      }
    }
    const timer = setInterval(() => {
      if (!el.paused) save()
    }, 10000)
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', save)
    el.addEventListener('pause', save)
    el.addEventListener('seeked', save)
    el.addEventListener('ended', save)
    return () => {
      clearInterval(timer)
      save()
      el.pause()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', save)
      el.removeEventListener('pause', save)
      el.removeEventListener('seeked', save)
      el.removeEventListener('ended', save)
    }
  }, [a, p.id, mark, src])
  const [offset, setOffset] = useState(0)
  function play(time: number) {
    setOffset(time)
    setStart(true)
  }
  return (
    <div className="liveView">
      <Header title={p.kind === 'live' ? 'Live Replay' : 'Video'} back />
      <div className="liveMedia">
        {error || failed ? (
          <MediaError a={a} error={error || failed} />
        ) : src ? (
          <video
            ref={ref}
            playsInline
            controls
            src={src}
            poster={a.local ? a.preview : undefined}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget
              if (offset && el.duration > offset) el.currentTime = offset
              void el.play().catch(() => {})
            }}
            onError={() => setFailed('Format ini belum bisa diputar di perangkatmu.')}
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
      </div>
      <div className="sheet">
        <Author p={p} />
        <h2>{p.caption}</h2>
        {a.duration && <small>{fmt(a.duration)}</small>}
        <Actions p={p} />
      </div>
    </div>
  )
}
function Slide({
  p,
  story,
  next,
  prev,
  hasNext,
  hasPrev,
  muted,
  setMuted,
  index,
  count,
}: {
  p: Post
  story: boolean
  next: () => void
  prev: () => void
  hasNext: boolean
  hasPrev: boolean
  muted: boolean
  setMuted: (v: boolean) => void
  index: number
  count: number
}) {
  const { prefs } = useSession(),
    a = p.assets[0],
    isVideo = video(a),
    back = useBack()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const [requested, request] = useState(!prefs.saver && !reduced),
    [paused, pause] = useState(!requested)
  const [held, hold] = useState(false),
    [hidden, hide] = useState(document.hidden),
    [contain, fit] = useState(false)
  const [caption, expand] = useState(false),
    [time, seek] = useState(0),
    [duration, setDuration] = useState(a.duration || 6)
  const [failed, fail] = useState(''),
    [buffer, buffering] = useState(false)
  const { src, error } = useMedia(isVideo ? a : undefined, requested)
  const el = useRef<HTMLVideoElement>(null),
    start = useRef([0, 0, 0]),
    playing = !paused && !held && !hidden && !caption
  const toggle = () => {
    request(true)
    pause(!paused)
  }
  useSeen(p)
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
    if (!isVideo && time >= 6 && !reduced) next()
  }, [isVideo, time, next, reduced])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (caption || e.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault()
        if (hasNext || story) next()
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
  }, [caption, hasNext, hasPrev, next, prev, story])
  function finish(e: TouchEvent) {
    hold(false)
    const [x, y, stamp] = start.current
    const dx = e.changedTouches[0].clientX - x,
      dy = e.changedTouches[0].clientY - y
    if (!story && Math.abs(dy) > 48 && Math.abs(dy) > Math.abs(dx)) {
      if (dy < 0 && hasNext) next()
      else if (dy > 0 && hasPrev) prev()
      return
    }
    start.current[2] = Date.now()
    if (Date.now() - stamp < 320) {
      if (!story) toggle()
      else if (x < innerWidth / 2 && hasPrev) prev()
      else next()
    }
  }
  const label = paused ? 'Putar' : 'Jeda'
  return (
    <div
      className={'viewer ' + (story ? 'story' : '')}
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > 40 && !story) {
          if (e.deltaY > 0 && hasNext) next()
          if (e.deltaY < 0 && hasPrev) prev()
        }
      }}
    >
      <div className="stage" style={{ aspectRatio: (a.width ?? 9) / (a.height ?? 16) }}>
        {error || failed ? (
          <MediaError a={a} error={error || failed} />
        ) : (
          <>
            {isVideo && src ? (
              <video
                ref={el}
                src={src}
                poster={a.local ? a.preview : undefined}
                playsInline
                muted={muted}
                loop={!story}
                style={{ objectFit: contain || Number(a.width) > Number(a.height) ? 'contain' : 'cover' }}
                onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onWaiting={() => buffering(true)}
                onPlaying={() => buffering(false)}
                onEnded={() => {
                  if (!reduced) next()
                  else pause(true)
                }}
                onError={(e) =>
                  fail(
                    e.currentTarget.error?.code === 2
                      ? 'Sambungan media terputus.'
                      : 'Format ini belum bisa diputar di perangkatmu.',
                  )
                }
              />
            ) : (
              <Picture post={p} tile />
            )}
            <button
              className="touchPlane"
              aria-label={story ? 'Story berikutnya' : label}
              onClick={(e) => {
                if (
                  e.detail === 0 ||
                  (Date.now() - start.current[2] > 1000 && !story) ||
                  (story && Date.now() - start.current[2] < 320 && start.current[1] === 0)
                ) {
                  if (story) {
                    if (e.clientX < innerWidth / 2 && hasPrev) prev()
                    else next()
                  } else toggle()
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
            {(paused || buffer) && (
              <button className="playBadge" aria-label={label} onClick={toggle}>
                {paused ? <Play fill="white" /> : '…'}
              </button>
            )}
          </>
        )}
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
            {story ? <Author p={p} /> : <h2>Video</h2>}
            {story ? (
              <button className="icon ml-auto" aria-label={label} onClick={toggle}>
                {paused ? <Play /> : <Pause />}
              </button>
            ) : (
              <button
                className="icon ml-auto"
                aria-label={contain ? 'Penuhi layar' : 'Pas di layar'}
                onClick={() => fit(!contain)}
              >
                {contain ? <Maximize /> : <Minimize />}
              </button>
            )}
          </div>
        </div>
        <div className="viewerBottom">
          <div className="copy">
            <Link to={'/kreator/' + p.channel.id}>
              <b>@{p.channel.handle}</b>
            </Link>
            <small>
              {platforms[p.channel.platform]} · {dateLabel(p)}
            </small>
            {p.caption.length > 86 ? (
              <button onClick={() => expand(true)}>{p.caption.slice(0, 75)}… Selengkapnya</button>
            ) : (
              <p>{p.caption}</p>
            )}
          </div>
          <div className="sideActions">
            <Link to={'/kreator/' + p.channel.id} aria-label="Profil">
              <Avatar c={p.channel} />
            </Link>
            <Actions p={p} />
            {!failed && isVideo && (
              <button
                className="icon"
                aria-label={muted ? 'Aktifkan suara' : 'Bisukan'}
                onClick={() => setMuted(!muted)}
              >
                {muted ? <VolumeX /> : <Volume2 />}
              </button>
            )}
          </div>
          {!failed && isVideo && src && (
            <input
              aria-label="Posisi video"
              className="seek"
              type="range"
              min="0"
              max={duration}
              step=".05"
              value={time}
              onChange={(e) => {
                if (el.current) el.current.currentTime = e.target.valueAsNumber
                seek(e.target.valueAsNumber)
              }}
            />
          )}
        </div>
      </div>
      <div className="stepper">
        <button className="icon" disabled={!hasPrev} aria-label="Sebelumnya" onClick={prev}>
          {story ? <ChevronLeft /> : <ChevronUp />}
        </button>
        <button className="icon" disabled={!hasNext && !story} aria-label="Berikutnya" onClick={next}>
          {story ? <ChevronRight /> : <ChevronDown />}
        </button>
      </div>
      {caption && (
        <Dialog title={p.channel.name} close={() => expand(false)}>
          <p>{p.caption}</p>
        </Dialog>
      )}
    </div>
  )
}
export default function Player({ kind, id }: { kind: string; id?: string }) {
  const loc = useLocation(),
    back = useBack(),
    story = kind === 'story'
  const [current, select] = useRemember<string | undefined>('clip', id || loc.state?.id)
  const single = usePost(current),
    [muted, setMuted] = useState(true)
  const rows = useRows(
    {
      mode: story ? 'stories' : 'clips',
      channels: story ? (single.post ? [single.post.channel.id] : []) : undefined,
    },
    72,
  )
  const queue = story
    ? rows.items
        .filter((p) => single.post && p.channel.id === single.post.channel.id && day(p) === day(single.post))
        .reverse()
    : rows.items
  const index = current ? queue.findIndex((p) => p.id === current) : 0
  const move = useCallback(
    (i: number) => {
      if (queue[i]) select(queue[i].id)
      else if (story) back()
      else if (i >= queue.length && rows.next) {
        select(undefined)
        rows.next()
      } else if (i < 0 && rows.prev) {
        select(undefined)
        rows.prev()
      }
    },
    [queue, select, story, back, rows],
  )
  if (kind === 'live')
    return single.post && single.post.assets.some(video) ? (
      <Live p={single.post} />
    ) : single.loading ? null : (
      <Empty />
    )
  if (story && (single.loading || rows.loading)) return null
  const p = queue[index] ?? single.post
  if (!p || (story && p.kind !== 'story') || (!story && p.kind !== 'short'))
    return rows.loading || single.loading ? null : (
      <Empty>
        Belum ada video atau Story di sini.
        <button className="action" onClick={back}>
          Kembali
        </button>
      </Empty>
    )
  return (
    <Slide
      key={p.id}
      p={p}
      story={story}
      muted={muted}
      setMuted={setMuted}
      next={() => move(index + 1)}
      prev={() => move(index - 1)}
      hasPrev={index > 0 || (!story && !!rows.prev)}
      hasNext={index >= 0 && (index < queue.length - 1 || (!story && !!rows.next))}
      index={index}
      count={queue.length}
    />
  )
}
