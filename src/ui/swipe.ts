// Geser antar menu utama. Halaman mengikuti jari, lalu halaman lama dan baru bergeser bersama di kompositor.
import { startTransition, useEffect, useState } from 'react'
export const tabs = ['/', '/jelajah', '/video', '/koleksi']
const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
type Leaving = { main: HTMLElement; way: number; offset: number; y: number }
let leaving: Leaving | undefined,
  sliding = false,
  finish: (() => void) | undefined
const waiting = new Set<() => void>()
/** Dipanggil saat halaman baru baru saja terpasang, sebelum layar digambar. */
export function settled() {
  const from = leaving
  leaving = undefined
  const main = document.querySelector<HTMLElement>('main')
  if (!from || !main || from.main.isConnected) return
  const root = document.documentElement
  root.dataset.slide = from.way > 0 ? 'next' : 'prev'
  // Halaman lama yang asli dipakai lagi sebagai lapisan yang bergeser keluar, jadi tidak ada salinan atau jeda.
  const ghost = document.createElement('div')
  ghost.className = 'ghost ' + (from.main.querySelector('.viewer') ? 'immersive' : 'shell')
  ghost.inert = true
  ghost.setAttribute('aria-hidden', 'true')
  from.main.style.transform = from.main.style.transition = ''
  from.main.querySelectorAll('video').forEach((v) => v.pause())
  ghost.append(from.main)
  document.body.append(ghost)
  if (from.y) ghost.scrollTop = from.y
  const width = innerWidth,
    // Setelah digeser jari, lanjutkan dengan laju jari. Setelah diketuk, mulai lebih lembut.
    options: KeyframeAnimationOptions = {
      duration: from.offset ? 260 : 300,
      easing: from.offset ? ease : 'cubic-bezier(0.3, 0.2, 0.1, 1)',
      fill: 'both',
    },
    x = (v: number) => ({ transform: 'translate3d(' + v + 'px, 0, 0)' })
  const moves = [
    ghost.animate([x(from.offset), x(-from.way * width)], options),
    main.animate([x(from.offset + from.way * width), x(0)], options),
  ]
  moves.forEach((m) => m.pause())
  // Kedua halaman digambar dulu di posisi awal. Tanpa ini beberapa frame pertama terlewat dan tampak melompat.
  requestAnimationFrame(() => requestAnimationFrame(() => finish === end && moves.forEach((m) => m.play())))
  const timer = setTimeout(() => finish?.(), 900)
  finish = () => {
    finish = undefined
    clearTimeout(timer)
    moves.forEach((m) => m.cancel())
    ghost.remove()
    delete root.dataset.slide
    sliding = false
    const run = [...waiting]
    waiting.clear()
    run.forEach((f) => f())
  }
  const end = finish
  moves[1].finished.then(() => finish === end && end()).catch(() => {})
}
export function slideTo(from: string, to: string, go: () => void, offset = 0) {
  finish?.()
  const a = tabs.indexOf(from),
    b = tabs.indexOf(to),
    main = document.querySelector<HTMLElement>('main')
  if (a < 0 || b < 0 || a === b || reduced() || !main) {
    go()
    return
  }
  const mine: Leaving = { main, way: b > a ? 1 : -1, offset, y: scrollY }
  leaving = mine
  sliding = true
  // Navigasi yang tidak jadi terpasang tidak boleh meninggalkan tanda.
  setTimeout(() => {
    if (leaving !== mine) return
    leaving = undefined
    sliding = false
    waiting.forEach((f) => f())
    waiting.clear()
  }, 1500)
  go()
}
/** False selama halaman masih bergeser. Dipakai untuk merender bagian yang terlihat lebih dulu. */
export function useArrived() {
  const [arrived, set] = useState(() => !sliding)
  useEffect(() => {
    if (arrived) return
    const done = () => startTransition(() => set(true))
    if (!sliding) return done()
    waiting.add(done)
    return () => void waiting.delete(done)
  }, [arrived])
  return arrived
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
