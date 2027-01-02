import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, RefreshCw, X } from 'lucide-react'
import { Link } from 'react-router'
import { isDrive, useBack, useSession } from '../app/session'
import { platforms, type Platform, type Channel } from '../domain/model'
import { useAvatar } from './media'
export { Logo } from './brand'
export function PlatformLabel({ platform }: { platform: Platform }) {
  if (platform !== 'youtube') return platforms[platform]
  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <svg viewBox="0 0 20 14" width="16" height="12" aria-hidden="true">
        <rect width="20" height="14" rx="4" fill="#ff0033" />
        <path d="M8 3.5 14 7 8 10.5Z" fill="white" />
      </svg>
      {platforms.youtube}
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
  variant?: 'sheet' | 'alert' | 'filter'
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const isFilter = variant === 'filter'
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={variant === 'alert' ? 'alert' : isFilter ? 'iosFilter' : undefined}
      aria-label={title}
      tabIndex={isFilter ? -1 : undefined}
      ref={ref}
      onPointerDownCapture={
        isFilter ? () => ref.current?.removeAttribute('data-kb') : undefined
      }
      onClickCapture={
        isFilter
          ? (e) => {
              const el = ref.current
              const target = e.target as HTMLElement | null
              // Lepas fokus kontrol filter saat mengetuk area non-kontrol di dalam panel.
              if (el && target && target !== el && !target.closest('button, input, select, label, option, a')) {
                const active = document.activeElement
                if (active && active !== el && el.contains(active)) el.focus({ preventScroll: true })
              }
            }
          : undefined
      }
      onKeyDownCapture={
        isFilter
          ? (e) => {
              // Tampilkan ring fokus hanya untuk navigasi keyboard, bukan pasca sentuhan/Escape picker.
              if (e.key === 'Tab') ref.current?.setAttribute('data-kb', 'true')
              else if (e.key.startsWith('Arrow') && (e.target as HTMLElement)?.tagName !== 'INPUT') {
                ref.current?.setAttribute('data-kb', 'true')
              }
            }
          : undefined
      }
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
      <section className={variant === 'alert' ? undefined : 'sheet'}>
        {variant === 'alert' ? (
          <h2>{title}</h2>
        ) : variant === 'filter' ? (
          <header className="filterHeading">
            <h2>{title}</h2>
            <button type="button" onClick={close}>
              Selesai
            </button>
          </header>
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
