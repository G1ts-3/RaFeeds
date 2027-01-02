import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { NavLink } from 'react-router'
import { current, onHead, reduced, tabs } from './swipe'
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
  const unfold = useRef<(stay?: boolean, fold?: boolean) => void>(() => {}),
    // Waktu terakhir halaman digulir ke bawah.
    sunk = useRef(0)
  // Digulir ke bawah: header naik dan bilah menutup ke kiri. Digulir ke atas: keduanya kembali.
  useEffect(() => {
    const el = root.current!
    const narrow = matchMedia('(max-width: 599px)')
    let y = scrollY,
      turn = y,
      down = false,
      byHand = false,
      folded = false
    const set = (on: boolean, stay = false) => {
      if (folded === on) return
      folded = on
      if (!stay) current()?.toggleAttribute('data-tucked', on)
      if (on) {
        const all = [...el.querySelectorAll<HTMLElement>('a[data-tab]')],
          pin = all[Math.max(0, goal.current, latest.current.index)]
        all.forEach((a) => a.toggleAttribute('data-pin', a === pin))
        el.style.setProperty('--shut', el.offsetHeight - el.offsetWidth + 'px')
        el.style.setProperty(
          '--home',
          el.offsetHeight / 2 - el.clientLeft - pin.offsetLeft - pin.offsetWidth / 2 + 'px',
        )
      }
      el.classList.toggle('mini', on)
    }
    const scroll = () => {
      const now = scrollY,
        step = now - y
      y = now
      if (!step || !byHand) return
      if (step > 0) sunk.current = performance.now()
      if (step > 0 !== down) {
        down = step > 0
        turn = now - step
      }
      if (now < 70) set(false)
      else if (down && now - turn > 28 && narrow.matches && !el.classList.contains('held')) set(true)
      else if (!down && turn - now > 14) set(false)
    }
    // Posisi yang dipulihkan aplikasi sendiri tidak dihitung sebagai guliran.
    const hand = () => (byHand = true)
    const show = (e: FocusEvent) => {
      if ((e.target as HTMLElement).matches?.(':focus-visible')) set(false)
    }
    const toggle = (e: Event) => {
      const next = (e as CustomEvent<{ fold?: boolean }>).detail?.fold
      if (typeof next !== 'boolean' || !narrow.matches || el.classList.contains('held')) return
      set(next, true)
    }
    // stay: header halaman yang ditinggalkan dibiarkan, karena halamannya sedang bergeser keluar.
    unfold.current = (stay = false, fold = false) => {
      set(fold && narrow.matches, stay)
      byHand = false
      y = turn = scrollY
      down = false
    }
    const wide = () => set(false)
    window.addEventListener('scroll', scroll, { passive: true })
    window.addEventListener('touchmove', hand, { passive: true })
    window.addEventListener('wheel', hand, { passive: true })
    window.addEventListener('keydown', hand)
    window.addEventListener('focusin', show)
    window.addEventListener('resize', wide)
    window.addEventListener('rafeeds:nav', toggle)
    return () => {
      current()?.removeAttribute('data-tucked')
      window.removeEventListener('scroll', scroll)
      window.removeEventListener('touchmove', hand)
      window.removeEventListener('wheel', hand)
      window.removeEventListener('keydown', hand)
      window.removeEventListener('focusin', show)
      window.removeEventListener('resize', wide)
      window.removeEventListener('rafeeds:nav', toggle)
    }
  }, [])
  useLayoutEffect(() => unfold.current(true, path.startsWith('/lihat/')), [path])
  // Lensa berangkat bersama halamannya, tidak menunggu alamatnya berganti.
  useEffect(
    () =>
      onHead((to) => {
        const next = tabs.indexOf(to)
        if (next < 0) return
        unfold.current(true)
        if (goal.current !== next) glide(next)
      }),
    [glide],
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
      size = 1,
      tap: [number, number] | undefined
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
      const mini = el.classList.contains('mini')
      tap = mini && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : undefined
      if (e.touches.length > 1 || !glass.offsetWidth || reduced() || mini) return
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
      if (tap) {
        // Bilah yang tertutup hanya dibuka. Halamannya tidak ikut bergulir atau diacak.
        const t = e.changedTouches[0],
          near = Math.hypot(t.clientX - tap[0], t.clientY - tap[1]) < 30
        tap = undefined
        if (e.type === 'touchend') {
          e.preventDefault()
          if (near) unfold.current()
        }
        return
      }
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
      // Lensa dan animasi halaman dimulai bersamaan tanpa jeda ganda antar-frame.
      const calmed = performance.now()
      if (to === mine && (el.classList.contains('mini') || calmed - sunk.current < 450)) {
        requestAnimationFrame(() => unfold.current())
      } else if (to === mine) {
        requestAnimationFrame(() => latest.current.go(tabs[to]))
      } else {
        latest.current.go(tabs[to])
      }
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
      <span className="pane" aria-hidden="true">
        <span className="glass" />
      </span>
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
            if (root.current!.classList.contains('mini')) unfold.current()
            else go(url)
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
