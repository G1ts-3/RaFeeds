import { useEffect, useMemo, useRef, useState, useCallback, type ReactNode, type TouchEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, Play, Pause, Volume2, VolumeX, Minimize, Maximize, X } from 'lucide-react'
import { dateLabel, day, fmt, platforms, profileKey, resume, video, type Post } from '../domain/model'
import { useCore, useMark, usePost, useSession, useBack, useRows, useRemember } from '../app/session'
import { Avatar, Empty, Header, Dialog } from '../ui/common'
import { Picture, useMedia, MediaError } from '../ui/media'
import { Actions, Author, storyLimit } from './feed'
import { nextQueue, prepare, shuffle } from './queue'
import { setMuted, useMuted } from '../ui/focus'
import { reduced as calm, sideDrag, Track, useArrived } from '../ui/swipe'
function useSeen(p: Post, active = true) {
  const { mark } = useSession()
  useEffect(() => {
    if (active) mark(p.id, { seen: Date.now() })
  }, [mark, p.id, active])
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
  const [offset, setOffset] = useState(prefs.saver ? 0 : at)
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
        <Actions p={p} />
      </div>
    </div>
  )
}
function Slide({
  p,
  active,
  filled,
  from = 0,
  story,
  next,
  prev,
  hasPrev,
  muted,
  setMuted,
  index,
  count,
}: {
  p: Post
  active: boolean
  filled: () => void
  from?: number
  story: boolean
  next: () => void
  prev: () => void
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
  const reduced = calm()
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
  const [visible, reveal] = useState(false)
  // Pemutar baru dinyalakan setelah halaman selesai bergeser. Pratinjaunya sudah tampil lebih dulu.
  const arrived = useArrived()
  const { src, error } = useMedia(isVideo ? a : undefined, requested && active && arrived)
  const el = useRef<HTMLVideoElement>(null),
    start = useRef([0, 0, 0]),
    playing = active && !paused && !held && !hidden && !caption
  const toggle = () => {
    request(true)
    pause(!paused)
  }
  useSeen(p, active)
  // Slide yang ditinggalkan kembali ke awal, siap dibuka lagi.
  useEffect(() => {
    if (active) return
    reveal(false)
    seek(0)
    fail('')
    buffering(false)
    expand(false)
    pause(prefs.saver || reduced)
  }, [active, prefs.saver, reduced])
  // Video berikutnya disiapkan setelah yang sekarang cukup terisi, supaya tidak berebut jaringan.
  const told = useRef(false)
  useEffect(() => {
    if (!active) told.current = false
    else if (!isVideo) filled()
  }, [active, isVideo, filled])
  function progress(v: HTMLVideoElement) {
    const end = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0
    if (told.current || !v.duration || end < Math.min(v.duration - 0.5, v.currentTime + 10)) return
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
        caption ||
        e.target instanceof HTMLInputElement ||
        document.querySelector('dialog[open]')
      )
        return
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
  }, [active, caption, hasPrev, next, prev])
  function finish(e: TouchEvent) {
    hold(false)
    const [x, y, stamp] = start.current
    const dx = e.changedTouches[0].clientX - x,
      dy = e.changedTouches[0].clientY - y
    start.current[2] = Date.now()
    // Geseran ditangani Deck. Di sini hanya ketukan.
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 10 && Date.now() - stamp < 320) {
      if (!story) toggle()
      else if (x < innerWidth / 2 && hasPrev) prev()
      else next()
    }
  }
  const label = paused ? 'Putar' : 'Jeda'
  const fitted = contain || Number(a.width) > Number(a.height)
  return (
    <>
      <div
        className={'stage' + (fitted ? ' fitted' : '')}
        style={{ aspectRatio: (a.width ?? 9) / (a.height ?? 16) }}
      >
        {error || failed ? (
          <MediaError a={a} error={error || failed} />
        ) : (
          <>
            <Picture post={p} tile eager />
            {active && isVideo && src && (
              <video
                ref={el}
                src={src}
                poster={a.local ? a.preview : undefined}
                playsInline
                muted={muted}
                loop={!story}
                className={visible ? 'shown' : ''}
                onLoadedData={() => reveal(true)}
                onTimeUpdate={(e) => {
                  seek(e.currentTarget.currentTime)
                  progress(e.currentTarget)
                }}
                onLoadedMetadata={(e) => {
                  setDuration(e.currentTarget.duration)
                  if (from && from < e.currentTarget.duration) e.currentTarget.currentTime = from
                }}
                onProgress={(e) => progress(e.currentTarget)}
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
            {active && (paused || buffer) && (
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
      {caption && (
        <Dialog title={p.channel.name} close={() => expand(false)}>
          <p>{p.caption}</p>
        </Dialog>
      )}
    </>
  )
}
/** Tumpukan slide yang mengikuti jari. Hanya slide aktif dan tetangganya yang terpasang. */
function Deck({
  story,
  count,
  index,
  select,
  leave,
  render,
}: {
  story: boolean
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
    side = useRef<ReturnType<typeof sideDrag> | null>(null),
    wheel = useRef(0)
  const axis = story ? 'X' : 'Y'
  const at = (extra = 0) => 'translate' + axis + '(calc(' + -index * 100 + '% + ' + extra + 'px))'
  function end(e: TouchEvent) {
    const t = touch.current
    touch.current = null
    if (!t?.axis) return
    t.release(e.timeStamp)
    if (side.current) {
      side.current.end(t.dx, t.speed)
      side.current = null
      return
    }
    const d = story ? t.dx : t.dy,
      size = story ? innerWidth : innerHeight,
      to = index + (d < 0 ? 1 : -1)
    track.current!.style.transition = ''
    track.current!.style.transform = at()
    if (t.axis !== axis.toLowerCase()) return
    if (Math.abs(d) < size * 0.16 && !(Math.abs(t.speed) > 0.35 && t.speed * d > 0)) return
    if (to >= 0 && to < count) select(to)
    else if (story) leave()
  }
  return (
    <div
      ref={root}
      className={'viewer ' + (story ? 'story' : '')}
      onWheel={(e) => {
        if (story || Math.abs(e.deltaY) < 30 || Date.now() - wheel.current < 450) return
        const to = index + Math.sign(e.deltaY)
        if (to < 0 || to >= count) return
        wheel.current = Date.now()
        select(to)
      }}
      onTouchStart={(e) => {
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
          side.current ??= sideDrag(root.current!, '/video', (to) => nav(to))
          side.current.move(t.dx)
          return
        }
        if (t.axis !== axis.toLowerCase()) return
        const d = story ? t.dx : t.dy,
          to = index + (d < 0 ? 1 : -1)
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
function Playlist({
  ids,
  story,
  first = 0,
  from = 0,
  days,
  more,
}: {
  ids: string[]
  days?: string[]
  story: boolean
  first?: number
  from?: number
  more?: () => void
}) {
  const back = useBack(),
    [index, setIndex] = useRemember('index', first),
    muted = useMuted()
  const select = useCallback(
    (i: number) => {
      if (i >= ids.length) {
        if (story) back()
        return
      }
      if (i < 0) return
      setIndex(i)
      if (i >= ids.length - 3) more?.()
    },
    [ids.length, story, back, setIndex, more],
  )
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
      render={(i, active) => (
        <Panel id={ids[i]} active={active} skip={next}>
          {(p) => (
            <Slide
              p={p}
              active={active}
              filled={filled}
              from={i === first ? from : 0}
              story={story}
              muted={muted}
              setMuted={setMuted}
              next={next}
              prev={prev}
              hasPrev={i > 0}
              index={days ? i - days.indexOf(days[i]) : i}
              count={days ? days.lastIndexOf(days[i]) - days.indexOf(days[i]) + 1 : ids.length}
            />
          )}
        </Panel>
      )}
    />
  )
}
const nothing = (back: () => void) => (
  <Empty>
    Belum ada video atau Story di sini.
    <button className="action" onClick={back}>
      Kembali
    </button>
  </Empty>
)
function Clips({ first, from }: { first?: string; from?: number }) {
  const { source, version } = useSession(),
    back = useBack()
  // Tersimpan per kunjungan: kembali dari profil melanjutkan, membuka menu Video lagi mengacak ulang.
  const [ids, setIds] = useRemember<string[] | undefined>('queue', undefined)
  const empty = !ids?.length
  const set = useRef(setIds)
  set.current = setIds
  useEffect(() => {
    if (!empty) return
    let live = true
    nextQueue(source, true)
      .then((order) => {
        if (live)
          set.current(first && order.includes(first) ? [first, ...order.filter((id) => id !== first)] : order)
      })
      .catch(() => live && set.current([]))
    return () => {
      live = false
    }
  }, [source, version, empty, first])
  const more = useCallback(() => {
    if (!ids || new Set(ids).size < 2) return
    set.current([...ids, ...shuffle([...new Set(ids)], ids.at(-1))])
  }, [ids])
  useEffect(() => {
    // Koleksi kecil langsung disambung agar geseran tidak cepat habis.
    if (ids && ids.length > 1 && ids.length < 4) more()
  }, [ids, more])
  if (!ids) return null
  return ids.length ? <Playlist ids={ids} story={false} more={more} from={from} /> : nothing(back)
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
  return post && post.assets.some(video) ? <Live p={post} from={from} /> : loading ? null : <Empty />
}
export default function Player({ kind, id = '' }: { kind: string; id?: string }) {
  const loc = useLocation()
  if (kind === 'live') return <LivePlayer id={id} from={loc.state?.time} />
  if (kind === 'story') return <StoryPlayer id={id} />
  return <Clips first={id || loc.state?.id} from={loc.state?.time} />
}
