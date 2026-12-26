import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router'
import { appName, useBack } from '../app/session'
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
  const src = useAvatar(c)
  return src ? (
    <img className="avatar" width={size} height={size} src={src} alt="" />
  ) : (
    <span
      className="avatar fallback"
      style={{ width: size, height: size, '--hue': avatarHue(c.handle || c.name) } as CSSProperties}
    >
      {c.name.slice(0, 2).toUpperCase()}
    </span>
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
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section className="sheet">
        <div className="flex items-center justify-between">
          <h2>{title}</h2>
          <button aria-label="Tutup" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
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
export function Pager({ next, prev }: { next?: () => void; prev?: () => void }) {
  return next || prev ? (
    <div className="pager">
      {prev && (
        <button className="action" onClick={prev}>
          <ChevronLeft />
          Sebelumnya
        </button>
      )}
      {next && (
        <button className="action" onClick={next}>
          Berikutnya
          <ChevronRight />
        </button>
      )}
    </div>
  ) : null
}
