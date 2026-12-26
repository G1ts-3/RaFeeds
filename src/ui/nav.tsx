import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { NavLink } from 'react-router'
import { reduced, tabs } from './swipe'
/** Bilah menu dengan lensa kaca yang mengikuti jari. Tetap terpasang saat halaman berganti. Hanya transform dan opacity yang dianimasikan. */
export function GlassNav({
  path,
  items,
  go,
  before,
  after,
}: {
  path: string
  items: readonly (readonly [string, string, React.ComponentType])[]
  go: (url: string) => void
  before: ReactNode
  after: ReactNode
}) {
  const root = useRef<HTMLElement>(null),
    lens = useRef<HTMLSpanElement>(null),
    index = tabs.indexOf(path),
    latest = useRef({ go, index }),
    // Tab yang sedang dituju lensa. -1 berarti lensa tersembunyi.
    goal = useRef(-1)
  latest.current = { go, index }
  /** Posisi lensa yang terlihat sekarang, dalam satuan tab. */
  const seen = useCallback(() => {
    const el = root.current!,
      r = lens.current!.getBoundingClientRect(),
      size = lens.current!.offsetWidth
    return size
      ? (r.left + r.width / 2 - el.getBoundingClientRect().left - el.clientLeft - 5) / size - 0.5
      : goal.current
  }, [])
  /** Selalu berangkat dari posisi yang terlihat, jadi lensa tidak pernah mundur atau melompat. */
  const glide = useCallback(
    (to: number) => {
      const el = lens.current!,
        from = seen(),
        shape = getComputedStyle(el).transform,
        hidden = goal.current < 0
      goal.current = to
      el.getAnimations().forEach((a) => a instanceof CSSTransition || a.cancel())
      el.style.translate = to * 100 + '%'
      el.style.transform = ''
      if (hidden || reduced() || !el.offsetWidth) return
      const far = Math.abs(to - from) > 0.6
      el.animate(
        { translate: [from * 100 + '%', to * 100 + '%'] },
        { duration: far ? 380 : 240, easing: 'cubic-bezier(0.25, 0.9, 0.3, 1)' },
      )
      el.animate(
        {
          transform: [
            shape === 'none' ? 'scale(1)' : shape,
            ...(far ? ['scale(1.12, 0.95)'] : []),
            'scale(1)',
          ],
        },
        { duration: far ? 380 : 240, easing: 'ease-out' },
      )
    },
    [seen],
  )
  useLayoutEffect(() => {
    root.current!.classList.remove('going')
    root.current!.querySelectorAll('.under').forEach((l) => l.classList.remove('under'))
    if (index < 0) goal.current = -1
    // Setelah diketuk, lensa sudah berjalan ke sini lebih dulu.
    else if (goal.current !== index) glide(index)
  }, [index, glide])
  useEffect(() => {
    const el = root.current!,
      glass = lens.current!
    let box: DOMRect | undefined,
      at = -1,
      pos = 0,
      aimed = 0,
      stretch = 0,
      frame = 0,
      wait = 0,
      size = 1
    const links = () => [...el.querySelectorAll<HTMLElement>('a[data-tab]')]
    const paint = () => {
      frame = 0
      if (!box) return
      const gap = aimed - pos
      stretch += (Math.min(0.22, Math.abs(gap) * size * 0.012) - stretch) * 0.35
      pos += gap * 0.45
      glass.style.translate = pos * 100 + '%'
      glass.style.transform = 'scale(' + (1.1 + stretch) + ',' + (1.18 - stretch * 0.6) + ')'
      if (Math.abs(aimed - pos) * size > 0.4 || stretch > 0.01) frame = requestAnimationFrame(paint)
    }
    const aim = (clientX: number) => {
      const x = (clientX - box!.left - el.clientLeft - 5) / size
      aimed = Math.max(0, Math.min(tabs.length - 1, x - 0.5))
      const next = Math.max(0, Math.min(tabs.length - 1, Math.floor(x)))
      if (next !== at) {
        at = next
        links().forEach((l, i) => l.classList.toggle('under', i === at))
      }
      if (!frame) frame = requestAnimationFrame(paint)
    }
    const start = (e: TouchEvent) => {
      if (e.touches.length > 1 || !glass.offsetWidth || reduced()) return
      if (!(e.target as HTMLElement).closest('a[data-tab]')) return
      clearTimeout(wait)
      box = el.getBoundingClientRect()
      size = glass.offsetWidth
      pos = goal.current < 0 ? (e.touches[0].clientX - box.left - 6) / size - 0.5 : seen()
      stretch = 0
      glass.getAnimations().forEach((a) => a instanceof CSSTransition || a.cancel())
      glass.style.translate = pos * 100 + '%'
      el.classList.remove('going')
      el.classList.add('held')
      aim(e.touches[0].clientX)
    }
    const move = (e: TouchEvent) => box && aim(e.touches[0].clientX)
    const calm = () => {
      el.classList.remove('going')
      links().forEach((l) => l.classList.remove('under'))
    }
    const finish = (e: TouchEvent) => {
      if (!box) return
      box = undefined
      cancelAnimationFrame(frame)
      frame = 0
      const mine = latest.current.index,
        to = e.type === 'touchend' ? at : mine
      at = -1
      el.classList.remove('held')
      if (to >= 0) glide(to)
      if (to === mine) calm()
      else {
        // Warna menu tujuan bertahan sampai halamannya terpasang.
        el.classList.add('going')
        wait = window.setTimeout(calm, 1500)
      }
      if (e.type !== 'touchend') return
      // Ditangani di sini supaya tekan lama tidak berubah menjadi menu tautan.
      e.preventDefault()
      // Lensa dan warna menu digambar dulu sebelum halaman baru menyita waktu.
      requestAnimationFrame(() => setTimeout(() => latest.current.go(tabs[to])))
    }
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: true })
    el.addEventListener('touchend', finish)
    el.addEventListener('touchcancel', finish)
    el.addEventListener('contextmenu', menu)
    return () => {
      clearTimeout(wait)
      cancelAnimationFrame(frame)
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', finish)
      el.removeEventListener('touchcancel', finish)
      el.removeEventListener('contextmenu', menu)
    }
  }, [glide, seen])
  return (
    <nav ref={root}>
      <span ref={lens} className="lens" aria-hidden="true" style={{ opacity: index < 0 ? 0 : undefined }} />
      {before}
      {items.map(([url, label, Icon]) => (
        <NavLink
          to={url}
          key={url}
          data-tab
          draggable={false}
          aria-label={label}
          onClick={(e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey) return
            e.preventDefault()
            go(url)
          }}
        >
          <Icon />
          <span>{label}</span>
        </NavLink>
      ))}
      {after}
    </nav>
  )
}
