import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router'
import {
  Heart,
  Bookmark,
  Ellipsis,
  ChevronLeft,
  ChevronRight,
  GalleryHorizontalEnd,
  Play,
  Layers,
  ExternalLink,
  Radio,
  UserRound,
  ArrowUp,
  Filter,
  Volume2,
  VolumeX,
  Maximize2,
} from 'lucide-react'
import {
  audio,
  dateLabel,
  fmt,
  matroska,
  mediaRatio,
  resume,
  storyRings,
  video,
  type Asset,
  type Filter as Query,
  type Post,
} from '../domain/model'
import {
  useBack,
  useCore,
  useLive,
  useMark,
  useMarks,
  usePost,
  useRows,
  useSession,
  isDrive,
  type Mix,
} from '../app/session'
import { Avatar, Dialog, Empty, Header, Logo, Pager, PlatformLabel, RefreshButton } from '../ui/common'
import { Picture, useMedia, useVisible } from '../ui/media'
import { reduced, useArrived } from '../ui/swipe'
import { prepareAfter, setMuted, trackFocus, useMuted } from '../ui/focus'
import { Lightbox } from './lightbox'
import { Peek, useHold } from './peek'
import { SaveButton } from './save'
const opens = (p: Post) =>
  p.kind === 'short'
    ? '/video'
    : p.kind === 'live'
      ? '/live/' + p.id
      : p.kind === 'story'
        ? '/story/' + p.id
        : '/post/' + p.id
/** Daftar asal postingan. Pemutar gulir melanjutkan ke postingan berikutnya di daftar yang sama. */
export type Reel = {
  filter: Query
  mix?: Mix
  count: number
  title?: string
  /** Hanya postingan yang berisi video, untuk video yang diketuk di linimasa. */
  clips?: boolean
}
export const inReel = (p: Post) => p.kind !== 'story'
export const target = (p: Post, reel?: Reel) => (reel && inReel(p) ? '/lihat/' + p.id : opens(p))
export function Actions({ p, a, children }: { p: Post; a: Asset; children?: React.ReactNode }) {
  const { mark, notify } = useCore(),
    m = useMark(p.id)
  return (
    <div className="actions">
      <button
        className="icon heart"
        aria-label="Favorit"
        aria-pressed={!!m?.favorite}
        onClick={() => {
          mark(p.id, { favorite: !m?.favorite })
          notify(m?.favorite ? 'Dihapus dari favorit' : 'Ditambahkan ke favorit')
        }}
      >
        <Heart />
      </button>
      {children}
      <button
        className="icon"
        aria-label="Simpan"
        aria-pressed={!!m?.saved}
        onClick={() => {
          mark(p.id, { saved: !m?.saved })
          notify(m?.saved ? 'Dihapus dari tersimpan' : 'Disimpan')
        }}
      >
        <Bookmark />
      </button>
      <SaveButton p={p} a={a} />
    </div>
  )
}
export function Author({ p }: { p: Post }) {
  const c = p.channel
  return (
    <Link to={'/kreator/' + c.id} className="author">
      <Avatar c={c} />
      <span>
        <b>{c.name}</b>
        <small>
          {c.platform !== 'youtube' && '@' + c.handle + ' · '}
          <PlatformLabel platform={c.platform} /> · {dateLabel(p)}
        </small>
      </span>
    </Link>
  )
}
function Caption({ p, full = false }: { p: Post; full?: boolean }) {
  const [open, set] = useState(full),
    [long, setLong] = useState(false)
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || open) return
    const check = () => setLong(el.scrollHeight > el.clientHeight + 1)
    check()
    const observer = new ResizeObserver(check)
    observer.observe(el)
    return () => observer.disconnect()
  }, [open])
  if (!p.caption) return null
  return (
    <div className="caption">
      <p ref={ref} className={open ? '' : 'line-clamp-3'}>
        {p.caption}
      </p>
      {!open && long && (
        <button className="link" onClick={() => set(true)}>
          Selengkapnya
        </button>
      )}
    </div>
  )
}
/** Video yang berputar sendiri di atas pratinjaunya. */
export function Inline({
  a,
  clock,
  filled,
  onRatio,
  onProgress,
}: {
  a: Asset
  clock: { current: number }
  filled: () => void
  onRatio?: (ratio: number) => void
  onProgress?: (remaining: number) => void
}) {
  const { src } = useMedia(a, true),
    muted = useMuted(),
    [shown, show] = useState(false),
    told = useRef(false)
  if (!src) return null
  const update = (v: HTMLVideoElement) => {
    clock.current = v.currentTime
    if (onProgress && Number.isFinite(v.duration) && v.duration > 0)
      onProgress(Math.max(0, Math.floor(v.duration - v.currentTime)))
  }
  return (
    <video
      className={'inline' + (shown ? ' shown' : '') + (audio(a) ? ' sound' : '')}
      src={src}
      muted={muted}
      autoPlay
      loop
      playsInline
      disablePictureInPicture
      onLoadedMetadata={(e) => {
        const v = e.currentTarget
        if (onRatio && v.videoWidth > 0 && v.videoHeight > 0) onRatio(v.videoWidth / v.videoHeight)
        update(v)
      }}
      onPlaying={(e) => {
        show(true)
        update(e.currentTarget)
      }}
      onError={() => show(false)}
      onTimeUpdate={(e) => {
        const v = e.currentTarget
        update(v)
        const end = v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0
        if (told.current || end < Math.min(v.duration - 0.5, v.currentTime + 10)) return
        told.current = true
        filled()
      }}
    />
  )
}
/** Susunan foto seperti X: dua berdampingan, tiga dengan satu besar, empat jadi kotak 2×2. */
const cells = 4
export const Card = memo(function Card({
  p,
  detail = false,
  reel,
}: {
  p: Post
  detail?: boolean
  /** Dibaca saat video diketuk, jadi kartunya tidak digambar ulang ketika daftarnya bertambah. */
  reel?: () => Reel
}) {
  const { mark, prefs, source } = useCore(),
    m = useMark(p.id),
    [menu, setMenu] = useState(false),
    ref = useRef<HTMLElement>(null)
  const nav = useNavigate(),
    len = p.assets.length,
    i = Math.min(m?.slide ?? 0, len - 1),
    // Di feed hanya satu video per postingan yang berputar, yaitu yang pertama terlihat.
    lead = Math.max(0, p.assets.slice(0, cells).findIndex(video)),
    a = p.assets[detail ? i : lead],
    tiled = !detail && len > 1
  const strip = useRef<HTMLDivElement>(null),
    settle = useRef(0)
  const x = p.channel.platform === 'x'
  const advance = (n: number) => {
    const el = strip.current
    if (!el || n < 0 || n >= len) return
    el.scrollTo({ left: n * el.clientWidth, behavior: reduced() ? 'auto' : 'smooth' })
    mark(p.id, { slide: n })
  }
  const initial = useRef(i)
  useLayoutEffect(() => {
    const el = strip.current
    if (el && initial.current) el.scrollLeft = initial.current * el.clientWidth
    return () => clearTimeout(settle.current)
  }, [])
  const frame = useRef<HTMLDivElement>(null),
    clock = useRef(0),
    muted = useMuted(),
    [playing, play] = useState(false),
    [left, setLeft] = useState<number>(),
    [open, setOpen] = useState<{ index: number; time?: number; origin: string }>()
  const tick = useCallback((sec: number) => setLeft((prev) => (prev === sec ? prev : sec)), [])
  useEffect(() => {
    if (!playing) setLeft(undefined)
  }, [playing])
  // Web dengan Drive harus mengunduh seluruh file dulu, jadi di sana video menunggu diketuk.
  const arrived = useArrived()
  const auto =
    !detail &&
    !a.longForm &&
    a.mime !== matroska &&
    video(a) &&
    !prefs.saver &&
    !reduced() &&
    (!!a.local || !!source.direct)
  useEffect(() => {
    if (!auto || !arrived) return
    clock.current = 0
    return trackFocus({ el: frame.current!, set: play, prepare: () => source.prefetch?.(a, false) })
  }, [auto, arrived, a, source])
  const show = (item: Asset, n: number, e: React.MouseEvent) => {
    const time = item === a && playing && clock.current > 0.5 ? clock.current : undefined
    if (video(item)) setMuted(false)
    if (item.mime === matroska && source.mkvSurface) {
      nav(p.kind === 'story' ? target(p) : '/lihat/' + p.id, {
        state: { slide: n, reel: inReel(p) ? reel?.() : undefined },
      })
    } else if (video(item) && reel && inReel(p))
      nav('/lihat/' + p.id, { state: { time, slide: n, reel: reel() } })
    else if (p.kind === 'short' && !detail) nav('/video', { state: { id: p.id, time } })
    else if (p.kind === 'live') nav('/live/' + p.id, { state: { time } })
    else
      setOpen({
        index: n,
        time,
        origin: (e.clientX || innerWidth / 2) + 'px ' + (e.clientY || innerHeight / 2) + 'px',
      })
  }
  const viewed = useCallback(() => mark(p.id, { seen: Date.now() }), [p.id, mark])
  useVisible(ref, detail ? undefined : viewed)
  useEffect(() => {
    if (detail) viewed()
  }, [detail, viewed])
  const [measured, setMeasured] = useState<{ key: string; ratio: number }>()
  const assetKey = a.id + ':' + a.version
  const ratio =
    a.width && a.height
      ? a.width / a.height
      : measured?.key === assetKey
        ? measured.ratio
        : mediaRatio(p, a, 1)
  const recordRatio = useCallback(
    (next: number) => {
      if (a.width && a.height) return
      setMeasured((prev) =>
        prev?.key === assetKey && Math.abs(prev.ratio - next) < 0.01 ? prev : { key: assetKey, ratio: next },
      )
    },
    [a.width, a.height, assetKey],
  )
  const tall = p.assets.slice(0, cells).every((v) => (v.width ?? 1) < (v.height ?? 1))
  const postHeader = (
    <div className="postHead">
      <Author p={p} />
      <button aria-label="Lainnya" className="icon" onClick={() => setMenu(true)}>
        <Ellipsis />
      </button>
    </div>
  )
  const caption = <Caption p={p} full={detail} />
  const actions = (
    <Actions p={p} a={p.assets[i]}>
      {detail && len > 1 && (
        <div className="dots">
          {p.assets.map((item, n) => (
            <button
              key={item.id}
              aria-label={'Slide ' + (n + 1)}
              aria-current={i === n}
              onClick={() => advance(n)}
            >
              <i />
            </button>
          ))}
        </div>
      )}
    </Actions>
  )
  return (
    <article
      ref={ref}
      data-post={p.id}
      className={'post ' + (detail ? 'detail' : 'feedPost')}
      onClick={(e) => {
        // Seperti X: ketukan di luar tombol dan media membuka postingannya.
        const el = e.target as HTMLElement
        if (detail || !e.currentTarget.contains(el) || el.closest('a, button, dialog')) return
        if (!getSelection()?.toString()) nav('/post/' + p.id)
      }}
    >
      {!detail && postHeader}
      {!detail && caption}
      <div
        ref={frame}
        className={'frame' + (tiled ? ' cells n' + Math.min(len, cells) + (tall ? ' tall' : '') : '')}
        style={{ aspectRatio: detail || tiled ? undefined : Math.max(0.8, ratio) }}
        onKeyDown={(e) => {
          if (!detail) return
          if (e.key === 'ArrowRight') advance(i + 1)
          if (e.key === 'ArrowLeft') advance(i - 1)
        }}
      >
        {tiled &&
          p.assets.slice(0, cells).map((item, n) => {
            const shownDuration = playing && item === a && left !== undefined ? left : item.duration
            return (
              <div className="cell" key={item.id}>
                <button
                  className="mediaBtn"
                  aria-label={
                    (video(item) ? 'Putar video ' : 'Perbesar foto ') +
                    (n + 1) +
                    ' dari ' +
                    len +
                    ' ' +
                    p.channel.name
                  }
                  onClick={(e) => show(item, n, e)}
                >
                  <Picture post={p} index={n} tile />
                  {playing && item === a && (
                    <Inline
                      a={item}
                      clock={clock}
                      filled={() => prepareAfter(frame.current!)}
                      onProgress={tick}
                    />
                  )}
                  {video(item) && !(playing && item === a) && (
                    <span className="playBadge">
                      <Play fill="white" />
                    </span>
                  )}
                  {n === cells - 1 && len > cells && <span className="more">+{len - cells}</span>}
                </button>
                {shownDuration !== undefined && (playing && item === a && left !== undefined ? true : !!shownDuration) && (
                  <span className="badge">{fmt(shownDuration)}</span>
                )}
              </div>
            )
          })}
        {!tiled && (
          <div
            ref={strip}
            className="slides"
            onScroll={(e) => {
              const el = e.currentTarget
              clearTimeout(settle.current)
              settle.current = window.setTimeout(() => {
                const n = Math.round(el.scrollLeft / el.clientWidth)
                if (n !== i && n < len) mark(p.id, { slide: n })
              }, 90)
            }}
          >
            {p.assets.map((item, n) =>
              Math.abs(n - i) > 1 ? (
                <div key={item.id} className="slide" />
              ) : (
                <div key={item.id} className="slide" inert={n !== i}>
                  <button
                    className="mediaBtn"
                    aria-label={video(item) ? 'Putar ' + p.caption : 'Perbesar foto ' + p.channel.name}
                    onClick={(e) => show(item, n, e)}
                  >
                    <Picture
                      post={p}
                      index={n}
                      eager={n !== i && (detail || !!m?.seen)}
                      onRatio={n === i ? recordRatio : undefined}
                    />
                    {playing && n === i && video(item) && (
                      <Inline
                        a={item}
                        clock={clock}
                        filled={() => prepareAfter(frame.current!)}
                        onRatio={recordRatio}
                        onProgress={tick}
                      />
                    )}
                  </button>
                </div>
              ),
            )}
          </div>
        )}
        {detail && len > 1 && (
          <>
            <span className="badge">
              {i + 1}/{len}
            </span>
            {i > 0 && (
              <button className="carousel prev" aria-label="Slide sebelumnya" onClick={() => advance(i - 1)}>
                <ChevronLeft />
              </button>
            )}
            {i < len - 1 && (
              <button className="carousel next" aria-label="Slide berikutnya" onClick={() => advance(i + 1)}>
                <ChevronRight />
              </button>
            )}
          </>
        )}
        {!tiled && (playing && left !== undefined ? left : a.duration) !== undefined && !(!playing && !a.duration) && (
          <span className="badge">
            {p.kind === 'live' ? 'Live Replay · ' : ''}
            {fmt(playing && left !== undefined ? left : a.duration!)}
          </span>
        )}
        {playing && (
          <button
            className="sound"
            aria-label={muted ? 'Aktifkan suara' : 'Bisukan'}
            onClick={() => setMuted(!muted)}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </button>
        )}
      </div>
      {open && (
        <Lightbox
          p={p}
          index={open.index}
          from={open.time}
          origin={open.origin}
          close={(n) => {
            setOpen(undefined)
            if (n === i) return
            if (detail) advance(n)
            else mark(p.id, { slide: n })
          }}
        />
      )}
      <div className="postInfo">
        {detail && postHeader}
        {detail && x && caption}
        {actions}
        {detail && !x && caption}
        {!!p.missing && <small>Menunggu {p.missing} file</small>}
      </div>
      {menu && (
        <Dialog title="Informasi arsip" close={() => setMenu(false)}>
          <Author p={p} />
          <p>
            Diarsipkan {dateLabel(p, true)} · {len} media
          </p>
          {!detail && (
            <Link className="action" to={'/post/' + p.id}>
              <Maximize2 size={18} />
              Buka postingan
            </Link>
          )}
          <Link className="action" to="/jelajah" state={{ channel: p.channel.id }}>
            <Filter size={18} />
            Lihat kanal ini
          </Link>
          {a.link && (
            <a className="action" href={a.link} target="_blank" rel="noopener noreferrer">
              Buka di Drive
              <ExternalLink size={18} />
            </a>
          )}
        </Dialog>
      )}
    </article>
  )
})
export const Tile = memo(function Tile({ p, reel, eager }: { p: Post; reel?: Reel; eager?: boolean }) {
  const { source } = useCore()
  const a = p.assets[0],
    mkv = a.mime === matroska && source.mkvSurface
  return (
    <Link
      className="tile"
      data-tile={p.id}
      draggable={false}
      aria-label={p.channel.name + ' · ' + (p.caption || dateLabel(p))}
      to={mkv && p.kind !== 'story' ? '/lihat/' + p.id : target(p, reel)}
      state={mkv ? { id: p.id, reel, slide: 0 } : { id: p.id, reel }}
    >
      <Picture post={p} tile eager={eager} />
      {(p.assets.length > 1 || video(a) || p.kind === 'story') && (
        <span className="badge">
          {p.kind === 'story' ? (
            <GalleryHorizontalEnd />
          ) : p.assets.length > 1 ? (
            <Layers />
          ) : p.kind === 'live' ? (
            <Radio />
          ) : (
            <Play fill="white" />
          )}
          {a.duration ? fmt(a.duration) : null}
        </span>
      )}
    </Link>
  )
})
export function Grid({ items, reel }: { items: Post[]; reel?: Reel }) {
  const arrived = useArrived(),
    direct = !!useCore().source.direct,
    ref = useRef<HTMLDivElement>(null),
    [held, hold] = useState<Post>()
  useHold(ref, (id) => hold(items.find((p) => p.id === id)))
  const wide =
    items.length > 0 && items.every((p) => p.channel.platform === 'youtube' && mediaRatio(p, p.assets[0]) > 1)
  return (
    <>
      <div className={'gridMedia' + (wide ? ' wide' : '')} ref={ref}>
        {(arrived ? items : items.slice(0, 9)).map((p, n) => (
          // Baris teratas dimuat walau halamannya belum dibuka, supaya langsung terisi saat digeser masuk.
          <Tile key={p.id} p={p} reel={reel} eager={direct && n < 9} />
        ))}
      </div>
      {held && <Peek p={held} reel={reel} close={() => hold(undefined)} />}
    </>
  )
}
/** Sedikit demi sedikit, supaya penambahan postingan tidak terasa saat menggulir. */
export const feedStep = 8
/** Cukup untuk semua akun, karena satu akun bisa punya puluhan Story. */
export const storyLimit = 600
function Stories() {
  const { prefs } = useCore(),
    marks = useMarks(),
    { items } = useRows({ mode: 'stories' }, storyLimit),
    arrived = useArrived()
  const list = storyRings(items, prefs.groups, (p) => !!marks[p.id]?.seen)
  return list.length ? (
    <section className="stories" aria-label="Story">
      {(arrived ? list : list.slice(0, 7)).map(({ p, seen }) => (
        <Link aria-label={'Story ' + p.channel.name + ' ' + dateLabel(p)} key={p.id} to={target(p)}>
          <span className={'ring ' + (seen ? 'seen' : '')}>
            <Avatar c={p.channel} size={56} />
          </span>
          {p.channel.name.split(' ')[0]}
        </Link>
      ))}
    </section>
  ) : null
}
/** Video di linimasa dibuka di pemutar gulir, lalu berlanjut ke video berikutnya di linimasa yang sama. */
export function useClips(reel: Reel) {
  const now = useRef(reel)
  now.current = reel
  return useCallback((): Reel => ({ ...now.current, clips: true }), [])
}
export function Feed() {
  const { busy, fresh, showNew, source, leave, channels, mix, renew } = useSession(),
    way: Mix = { order: 'acak', stamp: mix.feed, lead: mix.lead },
    rows = useRows({ mode: 'feed' }, feedStep, way),
    clips = useClips({ filter: { mode: 'feed' }, mix: way, count: rows.count, title: 'Beranda' }),
    [broken, noPhoto] = useState(false),
    live = useLive(),
    arrived = useArrived()
  return (
    <>
      <header className="bar homebar">
        <button
          aria-label="Ke atas atau acak ulang"
          onClick={() => {
            if (scrollY > 0) {
              const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
              window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
            } else {
              renew('feed')
            }
          }}
        >
          <Logo />
        </button>
        {!isDrive(source) && (
          <button className="demoFlag" aria-label="Keluar demo" onClick={() => leave(false)}>
            Data contoh · Keluar
          </button>
        )}
        <div className="flex items-center ml-auto">
          <RefreshButton where="feed" />
          <Link className="account icon" aria-label="Pengaturan akun" to="/pengaturan">
            {source.photo && !broken ? (
              <img
                className="avatar"
                src={source.photo}
                alt=""
                referrerPolicy="no-referrer"
                style={{ width: 34, height: 34 }}
                onError={() => noPhoto(true)}
              />
            ) : (
              <UserRound size={20} />
            )}
          </Link>
        </div>
      </header>
      <Stories />
      {fresh > 0 &&
        live &&
        createPortal(
          <button className="fresh action" onClick={showNew}>
            <ArrowUp />
            {fresh} postingan baru
          </button>,
          document.body,
        )}
      {!rows.loading && !rows.items.length && (
        <Empty>
          {busy
            ? 'Sedang mengambil arsip dari Drive…'
            : channels.length
              ? 'Belum ada postingan di sini.'
              : 'Belum ada arsip RaKeepsake yang terbaca di akun ini.'}
          {!busy && (
            <Link to="/pengaturan/sumber" className="action">
              Periksa sumber
            </Link>
          )}
        </Empty>
      )}
      {(arrived ? rows.items : rows.items.slice(0, 2)).map((p) => (
        <Card key={p.id} p={p} reel={clips} />
      ))}
      {arrived && <Pager {...rows} />}
    </>
  )
}
export function Detail({ id }: { id: string }) {
  const { post, loading } = usePost(id),
    close = useBack()
  return (
    <div
      className="detailView"
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section role="dialog" aria-modal="true" aria-label="Postingan">
        <Header title="Postingan" back>
          <RefreshButton />
        </Header>
        {post ? <Card p={post} detail /> : !loading && <Empty />}
      </section>
    </div>
  )
}
export function Continue({ compact = false }: { compact?: boolean }) {
  const marks = useMarks()
  const ids = Object.keys(marks)
    .filter((id) => marks[id].progress)
    .sort((a, b) => marks[b].progress!.updated - marks[a].progress!.updated)
  const { items } = useRows({ ids: ids.slice(0, 18) })
  const list = items
    .filter((p) => resume(p, marks[p.id]))
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  const queue = list.map((p) => p.id),
    reel: Reel = {
      filter: { ids: queue, pinned: queue.length },
      count: 18,
      title: 'Lanjut menonton',
      clips: true,
    }
  return list.length ? (
    <section className="continue">
      <h2>Lanjut menonton</h2>
      <div className="strip">
        {list.slice(0, compact ? 1 : 18).map((p) => (
          <Link key={p.id} to={'/lihat/' + p.id} state={{ id: p.id, reel }}>
            <Picture post={p} tile />
            <b>{p.caption || p.channel.name}</b>
            <small>Lanjut {fmt(resume(p, marks[p.id]))}</small>
          </Link>
        ))}
      </div>
    </section>
  ) : null
}
