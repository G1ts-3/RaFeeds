// Geser antar menu utama. Halaman mengikuti jari, lalu View Transition menyambung halaman lama dan baru.
export const tabs = ['/', '/jelajah', '/video', '/koleksi']
const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
let ready: (() => void) | undefined
/** Dipanggil setelah halaman baru terpasang. Menunggu isinya sebentar agar tidak bergeser dalam keadaan kosong. */
export function settled() {
  const done = ready
  if (!done) return
  ready = undefined
  const until = performance.now() + 180
  const check = () => {
    if (performance.now() > until || document.querySelector('main :is(article, .tile, .panel, .empty)'))
      done()
    else setTimeout(check, 16)
  }
  check()
}
export function slideTo(from: string, to: string, go: () => void, offset = 0) {
  const a = tabs.indexOf(from),
    b = tabs.indexOf(to)
  if (a < 0 || b < 0 || a === b || reduced() || !document.startViewTransition) {
    go()
    return
  }
  const root = document.documentElement
  root.dataset.slide = b > a ? 'next' : 'prev'
  root.style.setProperty('--drag', offset + 'px')
  const change = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        ready = resolve
        setTimeout(resolve, 500)
        go()
      }),
  )
  change.ready.catch(() => {})
  void change.finished.finally(() => {
    delete root.dataset.slide
    root.style.removeProperty('--drag')
  })
}
/** Menggerakkan elemen halaman secara horizontal selama jari menyentuh layar. */
export function sideDrag(el: HTMLElement, path: string, go: (to: string) => void) {
  const index = tabs.indexOf(path)
  const shift = (dx: number) => (tabs[index + (dx < 0 ? 1 : -1)] ? dx : dx * 0.22)
  return {
    move(dx: number) {
      el.style.transition = 'none'
      el.style.transform = 'translateX(' + shift(dx) + 'px)'
    },
    end(dx: number, speed: number) {
      const to = tabs[index + (dx < 0 ? 1 : -1)]
      if (to && (Math.abs(dx) > innerWidth * 0.24 || (Math.abs(speed) > 0.45 && speed * dx > 0))) {
        slideTo(path, to, () => go(to), dx)
        return
      }
      el.style.transition = 'transform 0.28s ' + ease
      el.style.transform = 'translateX(0)'
      // Transform yang tertinggal mengubah acuan elemen fixed di dalam halaman.
      setTimeout(() => {
        if (el.style.transform === 'translateX(0px)') el.style.transform = el.style.transition = ''
      }, 300)
    },
  }
}
/** Sentuhan pada baris yang memang bisa digeser atau kolom isian tidak memindah menu. */
export function ownsSwipe(target: EventTarget | null, root: HTMLElement) {
  for (let el = target as HTMLElement | null; el && el !== root; el = el.parentElement) {
    if (el.matches('input, select, textarea, dialog')) return true
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}
/** Melacak satu jari dan mengunci arahnya setelah gerakan pertama yang jelas. */
export class Track {
  axis?: 'x' | 'y'
  dx = 0
  dy = 0
  speed = 0
  private last = 0
  private at = 0
  constructor(
    private x: number,
    private y: number,
  ) {}
  move(x: number, y: number, now: number) {
    this.dx = x - this.x
    this.dy = y - this.y
    if (!this.axis && Math.max(Math.abs(this.dx), Math.abs(this.dy)) > 9)
      this.axis = Math.abs(this.dx) > Math.abs(this.dy) * 1.2 ? 'x' : 'y'
    const pos = this.axis === 'x' ? x : y
    if (this.at && now > this.at) this.speed = 0.6 * ((pos - this.last) / (now - this.at)) + 0.4 * this.speed
    this.last = pos
    this.at = now
  }
  /** Jari yang berhenti sebelum diangkat tidak dihitung sebagai lemparan. */
  release(now: number) {
    if (now - this.at > 90) this.speed = 0
  }
}
