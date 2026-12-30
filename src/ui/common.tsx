import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, RefreshCw, X } from 'lucide-react'
import { Link } from 'react-router'
import { appName, isDrive, useBack, useSession } from '../app/session'
import brand from '../app/brand.json'
import type { Channel } from '../domain/model'
import { useAvatar } from './media'
export function Logo() {
  return (
    <span className="brand">
      <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill={brand.base} />
        <g transform="translate(4,4)">
          <path d={brand.mark} stroke="white" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <circle cx="12" cy="12" r="3.7" fill={brand.accent} />
        </g>
      </svg>
      <span>{appName}</span>
    </span>
  )
}
function avatarHue(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360
  return h
}
export function Avatar({ c, size = 38 }: { c: Channel; size?: number }) {
  const src = useAvatar(c),
    [broken, setBroken] = useState<string>()
  return src && src !== broken ? (
    <img
      className="avatar"
      style={{ width: size, height: size }}
      src={src}
      alt=""
      decoding="async"
      onError={() => setBroken(src)}
    />
  ) : (
    <span
      className="avatar fallback"
      style={{ width: size, height: size, '--hue': avatarHue(c.handle || c.name) } as CSSProperties}
    >
      {c.name.slice(0, 2).toUpperCase()}
    </span>
  )
}
export function RefreshButton({ where }: { where?: 'feed' | 'explore' }) {
  const { source, busy, refreshing, renew, mix } = useSession()
  if (!where && !isDrive(source)) return null
  const stamp = where ? mix[where] : 0
  return (
    <button
      className="icon"
      aria-label="Muat ulang"
      aria-busy={refreshing}
      disabled={!!busy || refreshing}
      onClick={() => void renew(where)}
    >
      <RefreshCw
        key={stamp}
        className={refreshing ? 'motion-safe:animate-spin' : stamp ? 'spin' : ''}
        size={20}
      />
    </button>
  )
}
export function Header({
  title,
  children,
  back = false,
}: {
  title: string
  children?: ReactNode
  back?: boolean
}) {
  const close = useBack()
  return (
    <header className="bar">
      {back && (
        <button className="icon" aria-label="Kembali" onClick={close}>
          <ArrowLeft />
        </button>
      )}
      <h1>{title}</h1>
      <div className="ml-auto flex items-center">{children}</div>
    </header>
  )
}
export function Dialog({
  title,
  close,
  variant = 'sheet',
  children,
}: {
  title: string
  close: () => void
  variant?: 'sheet' | 'alert'
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={variant === 'alert' ? 'alert' : undefined}
      aria-label={title}
      ref={ref}
      onKeyDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section className={variant === 'sheet' ? 'sheet' : undefined}>
        {variant === 'alert' ? (
          <h2>{title}</h2>
        ) : (
          <div className="flex items-center justify-between">
            <h2>{title}</h2>
            <button aria-label="Tutup" className="icon" onClick={close}>
              <X />
            </button>
          </div>
        )}
        {children}
        {variant === 'alert' && <button onClick={close}>Batal</button>}
      </section>
    </dialog>
  )
}
export function Empty({ children }: { children?: ReactNode }) {
  return (
    <div className="empty">
      {children ?? (
        <>
          Arsip ini belum tersedia.
          <Link className="action" to="/jelajah" replace>
            Buka Jelajah
          </Link>
        </>
      )}
    </div>
  )
}
/** Memuat halaman berikutnya sebelum ujung daftar terlihat. */
export function Pager({ next }: { next?: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!next) return
    const watch = new IntersectionObserver(([e]) => e.isIntersecting && next(), { rootMargin: '2200px' })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  })
  return <div ref={ref} aria-hidden="true" />
}
