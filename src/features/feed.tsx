import { useCallback, useEffect, useRef, useState } from 'react'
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
  RefreshCw,
  UserRound,
  ArrowUp,
  Filter,
} from 'lucide-react'
import { dateLabel, day, fmt, platforms, resume, video, type Post } from '../domain/model'
import { useBack, usePost, useRows, useSession, isDrive } from '../app/session'
import { Avatar, Dialog, Empty, Header, Logo, Pager } from '../ui/common'
import { Picture, useVisible } from '../ui/media'
export const target = (p: Post) =>
  p.kind === 'short'
    ? '/video'
    : p.kind === 'live'
      ? '/live/' + p.id
      : p.kind === 'story'
        ? '/story/' + p.id
        : '/post/' + p.id
export function Actions({ p, children }: { p: Post; children?: React.ReactNode }) {
  const { marks, mark, notify } = useSession(),
    m = marks[p.id]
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
          @{c.handle} · {platforms[c.platform]} · {dateLabel(p)}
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
export function Card({ p, detail = false }: { p: Post; detail?: boolean }) {
  const { marks, mark } = useSession(),
    [menu, setMenu] = useState(false),
    ref = useRef<HTMLElement>(null)
  const nav = useNavigate(),
    len = p.assets.length,
    i = Math.min(marks[p.id]?.slide ?? 0, len - 1),
    a = p.assets[i]
  const start = useRef([0, 0]),
    swiped = useRef(false)
  const x = p.channel.platform === 'x'
  const advance = (n: number) => {
    if (n >= 0 && n < len) mark(p.id, { slide: n })
  }
  const viewed = useCallback(() => mark(p.id, { seen: Date.now() }), [p.id, mark])
  useVisible(ref, detail ? undefined : viewed)
  useEffect(() => {
    if (detail) viewed()
  }, [detail, viewed])
  const ratio = a.width && a.height ? a.width / a.height : 1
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
    <Actions p={p}>
      {len > 1 && (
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
    <article ref={ref} data-post={p.id} className={'post ' + (detail ? 'detail ' : '') + (x ? 'xPost' : '')}>
      {!detail && postHeader}
      {x && !detail && caption}
      <div
        className="frame"
        style={{ aspectRatio: detail ? undefined : Math.max(0.8, ratio) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') advance(i + 1)
          if (e.key === 'ArrowLeft') advance(i - 1)
        }}
        onTouchStart={(e) => {
          swiped.current = false
          start.current = [e.touches[0].clientX, e.touches[0].clientY]
        }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - start.current[0],
            dy = e.changedTouches[0].clientY - start.current[1]
          if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            swiped.current = true
            advance(i + (dx > 0 ? -1 : 1))
          }
        }}
      >
        {detail && !video(a) ? (
          <Picture key={a.id} post={p} index={i} />
        ) : (
          <button
            className="mediaBtn"
            aria-label={video(a) ? 'Putar ' + p.caption : 'Buka postingan ' + p.channel.name}
            onPointerDown={() => (swiped.current = false)}
            onClick={() => {
              if (!swiped.current) nav(detail ? '/live/' + p.id : target(p), { state: { id: p.id } })
            }}
          >
            <Picture key={a.id} post={p} index={i} />
          </button>
        )}
        {len > 1 && (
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
        {a.duration && (
          <span className="badge">
            {p.kind === 'live' ? 'Live Replay · ' : ''}
            {fmt(a.duration)}
          </span>
        )}
      </div>
      <div className="postInfo">
        {detail && postHeader}
        {detail && x && caption}
        {actions}
        {!x && caption}
        {!!p.missing && <small>Menunggu {p.missing} file</small>}
      </div>
      {menu && (
        <Dialog title="Informasi arsip" close={() => setMenu(false)}>
          <Author p={p} />
          <p>
            Diarsipkan {dateLabel(p, true)} · {len} media
          </p>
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
}
export function Tile({ p }: { p: Post }) {
  const a = p.assets[0]
  return (
    <Link
      className="tile"
      aria-label={p.channel.name + ' · ' + (p.caption || dateLabel(p))}
      to={target(p)}
      state={{ id: p.id }}
    >
      <Picture post={p} tile />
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
}
export function Grid({ items }: { items: Post[] }) {
  return (
    <div className="gridMedia">
      {items.map((p) => (
        <Tile key={p.id} p={p} />
      ))}
    </div>
  )
}
function Stories() {
  const { marks } = useSession(),
    { items } = useRows({ mode: 'stories' }, 72)
  const groups = new Map<string, Post[]>()
  for (const p of items) {
    const key = p.channel.id + day(p)
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  const list = [...groups.values()]
    .map((g) => ({ p: g.find((p) => !marks[p.id]?.seen) ?? g[0], seen: g.every((p) => marks[p.id]?.seen) }))
    .sort((a, b) => Number(a.seen) - Number(b.seen))
  return list.length ? (
    <section className="stories" aria-label="Story">
      {list.map(({ p, seen }) => (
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
export function Feed() {
  const rows = useRows({ mode: 'feed' }),
    { sync, busy, fresh, showNew, source, leave, channels } = useSession()
  return (
    <>
      <header className="bar homebar">
        <button
          aria-label="Ke atas atau periksa pembaruan"
          onClick={() => {
            if (scrollY > 0) {
              const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
              window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
            } else {
              void sync()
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
          <button className="icon" aria-label="Sinkronkan" onClick={() => sync()} disabled={!!busy}>
            <RefreshCw size={20} />
          </button>
          <Link className="account icon" aria-label="Pengaturan akun" to="/pengaturan">
            <UserRound size={20} />
          </Link>
        </div>
      </header>
      <Stories />
      {fresh > 0 && (
        <button className="fresh action" onClick={showNew}>
          <ArrowUp />
          {fresh} postingan baru
        </button>
      )}
      {!rows.loading && !rows.items.length && (
        <Empty>
          {busy
            ? 'Sedang mengambil arsip dari Drive…'
            : channels.length
              ? 'Belum ada postingan di sini.'
              : 'Pilih arsip yang mau kamu lihat.'}
          {!busy && (
            <Link to="/pengaturan/sumber" className="action">
              Pilih sumber
            </Link>
          )}
        </Empty>
      )}
      {rows.items.map((p) => (
        <Card key={p.id} p={p} />
      ))}
      <Pager {...rows} />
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
        <Header title="Postingan" back />
        {post ? <Card p={post} detail /> : !loading && <Empty />}
      </section>
    </div>
  )
}
export function Continue({ compact = false }: { compact?: boolean }) {
  const { marks } = useSession()
  const ids = Object.keys(marks)
    .filter((id) => marks[id].progress)
    .sort((a, b) => marks[b].progress!.updated - marks[a].progress!.updated)
  const { items } = useRows({ ids: ids.slice(0, 18) })
  const list = items
    .filter((p) => resume(p, marks[p.id]))
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  return list.length ? (
    <section className="continue">
      <h2>Lanjut menonton</h2>
      <div className="strip">
        {list.slice(0, compact ? 1 : 18).map((p) => (
          <Link key={p.id} to={'/live/' + p.id}>
            <Picture post={p} tile />
            <b>{p.caption || p.channel.name}</b>
            <small>Lanjut {fmt(resume(p, marks[p.id]))}</small>
          </Link>
        ))}
      </div>
    </section>
  ) : null
}
