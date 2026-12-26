import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { NavLink } from 'react-router'
import { reduced, tabs } from './swipe'
let resting = -1
/** Bilah menu dengan lensa kaca yang mengikuti jari. Hanya transform dan opacity yang dianimasikan. */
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
    act = useRef(go)
  act.current = go
  const index = tabs.indexOf(path)
  useLayoutEffect(() => {
    const el = lens.current!
    const from = resting
    resting = index
    if (index < 0) return
    // Navigasi memasang ulang bilah ini, jadi lensa berangkat dari posisi terakhirnya.
    if (from >= 0 && from !== index && !reduced()) {
      const way = Math.sign(index - from)
      el.animate(
        [
          { transform: 'translateX(' + from * 100 + '%)' },
          {
            transform: 'translateX(' + (from + (index - from) * 0.62) * 100 + '%) scale(1.16, 0.94)',
            offset: 0.4,
          },
          { transform: 'translateX(' + (index + way * 0.05) * 100 + '%) scale(0.97, 1.03)', offset: 0.74 },
          { transform: 'translateX(' + index * 100 + '%)' },
        ],
        { duration: 420, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' },
      )
    }
  }, [index])
  useEffect(() => {
    const el = root.current!,
      glass = lens.current!
    let box: DOMRect | undefined,
      at = -1,
      startX = 0,
      lastX = 0,
      stretch = 0,
      frame = 0,
      x = 0,
      size = 1
    const links = () => [...el.querySelectorAll<HTMLElement>('a[data-tab]')]
    const paint = () => {
      frame = 0
      if (!box) return
      stretch += (Math.min(0.22, Math.abs(x - lastX) * 0.012) - stretch) * 0.35
      lastX += (x - lastX) * 0.45
      glass.style.transform =
        'translateX(' +
        (lastX - size / 2) +
        'px) scale(' +
        (1.1 + stretch) +
        ',' +
        (1.18 - stretch * 0.6) +
        ')'
      if (Math.abs(x - lastX) > 0.4 || stretch > 0.01) frame = requestAnimationFrame(paint)
    }
    const aim = (clientX: number) => {
      const inner = box!.width - 10
      x = Math.max(size / 2, Math.min(inner - size / 2, clientX - box!.left - 5))
      const next = Math.min(tabs.length - 1, Math.floor(x / size))
      if (next !== at) {
        at = next
        links().forEach((l, i) => l.classList.toggle('under', i === at))
      }
      if (!frame) frame = requestAnimationFrame(paint)
    }
    const start = (e: TouchEvent) => {
      if (e.touches.length > 1 || !glass.offsetWidth || reduced()) return
      if (!(e.target as HTMLElement).closest('a[data-tab]')) return
      box = el.getBoundingClientRect()
      size = glass.offsetWidth
      startX = e.touches[0].clientX
      lastX = Math.max(0, tabs.indexOf(path)) * size + size / 2
      stretch = 0
      glass.getAnimations().forEach((a) => a.cancel())
      el.classList.add('held')
      aim(startX)
    }
    const move = (e: TouchEvent) => box && aim(e.touches[0].clientX)
    const finish = (e: TouchEvent) => {
      if (!box) return
      box = undefined
      cancelAnimationFrame(frame)
      frame = 0
      const to = tabs[at]
      at = -1
      el.classList.remove('held')
      links().forEach((l) => l.classList.remove('under'))
      const mine = tabs.indexOf(path)
      if (mine >= 0) glass.style.transform = 'translateX(' + mine * 100 + '%)'
      if (e.type !== 'touchend') return
      // Ditangani di sini supaya tekan lama tidak berubah menjadi menu tautan.
      e.preventDefault()
      if (to) {
        // Lensa sudah berada di tujuan, jadi halaman baru tidak menganimasikannya dua kali.
        if (Math.abs(lastX - (tabs.indexOf(to) + 0.5) * size) < size * 0.4) resting = tabs.indexOf(to)
        act.current(to)
      }
    }
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: true })
    el.addEventListener('touchend', finish)
    el.addEventListener('touchcancel', finish)
    el.addEventListener('contextmenu', menu)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', finish)
      el.removeEventListener('touchcancel', finish)
      el.removeEventListener('contextmenu', menu)
    }
  }, [path])
  return (
    <nav ref={root}>
      <span
        ref={lens}
        className="lens"
        aria-hidden="true"
        style={{
          transform: 'translateX(' + Math.max(0, index) * 100 + '%)',
          opacity: index < 0 ? 0 : undefined,
        }}
      />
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
