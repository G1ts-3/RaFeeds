// Geser antar menu utama. Halaman menu tetap terpasang di luar layar, jadi pindah menu hanya menggeser dua lapisan
// di kompositor. Navigasinya menyusul saat geseran sudah berjalan.
import { startTransition, useEffect, useState } from 'react'
import { androidApp } from '../data/android'
export const tabs = ['/', '/jelajah', '/video', '/koleksi']
const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const narrow = matchMedia('(max-width: 599px)')
/** Di layar lebar menu berada di samping, jadi halaman langsung diganti tanpa geseran. */
export const slides = () => narrow.matches && !reduced()
/** Lebar layar HP bisa pecahan (392,7 px). Dibulatkan ke atas supaya halaman sebelah tidak mengintip di tepi. */
const span = () => Math.ceil(document.documentElement.getBoundingClientRect().width)
/** Jarak tambahan untuk halaman yang hanya menunggu di samping. */
const gap = 16
type Move = { end: () => void; landed: boolean; over: boolean }
let on: HTMLElement | undefined,
  move: Move | undefined,
  pending: { way: number; offset: number; path: string } | undefined
const tops = new WeakMap<HTMLElement, number>(),
  waiting = new Set<() => void>(),
  heads = new Set<(path: string) => void>()
let summon: (path: string) => void = () => {}
/** Shell memasang halaman yang belum pernah dibuka saat jari mulai menuju ke sana. */
export const onSummon = (f: (path: string) => void) => void (summon = f)
/** Diberi tahu tujuan sejak geseran dimulai, sebelum alamatnya berganti. */
export function onHead(f: (path: string) => void) {
  heads.add(f)
  return () => void heads.delete(f)
}
/** Halaman yang sedang menempati layar. */
export const current = () => on
export const isSliding = () => !!move || !!pending
export const whenStill = (f: () => void) => (isSliding() ? void waiting.add(f) : f())
const find = (path: string) =>
  document.querySelector<HTMLElement>('main[data-path="' + path + '"]:not([data-at="on"])') ?? undefined
/**
 * on: halaman biasa yang digulir. side: melayang di posisi gulir yang sama, siap digeser. off: tidak digambar.
 * Ketiganya memakai lapisan yang sama, jadi isinya tidak digambar ulang saat berganti peran.
 */
function put(el: HTMLElement, at: 'on' | 'side' | 'off') {
  const y = at === 'side' ? (tops.get(el) ?? 0) : 0,
    bar = el.querySelector<HTMLElement>('.bar')
  el.dataset.at = at
  el.removeAttribute('aria-hidden')
  el.style.top = y ? -y + 'px' : ''
  if (bar) bar.style.translate = y ? '0 ' + y + 'px' : ''
  // Halaman yang tadinya menunggu di samping layar tidak boleh membawa geserannya saat ditampilkan lagi.
  if (at !== 'side') el.style.transform = ''
  if (at === 'off') el.removeAttribute('data-tucked')
}
/**
 * Di aplikasi, halaman menu lain menunggu persis di samping layar dalam keadaan sudah tergambar.
 * Tanpa ini bukaan pertama tiap menu tersendat karena gambarnya baru disusun saat bergeser.
 */
export function park() {
  if (!androidApp || !on || isSliding()) return
  const here = tabs.indexOf(on.dataset.path!),
    width = span()
  document.querySelectorAll<HTMLElement>('main.swipes').forEach((el) => {
    if (el === on) return
    if (here < 0 || !slides()) return put(el, 'off')
    if (el.dataset.at !== 'side') put(el, 'side')
    el.setAttribute('aria-hidden', 'true')
    el.style.transform = at((tabs.indexOf(el.dataset.path!) > here ? 1 : -1) * (width + gap))
  })
}
// Lebar layar berubah saat HP diputar, jadi halaman yang menunggu di samping ikut dipindah.
if (androidApp) window.addEventListener('resize', park)
let rest = 0
function still() {
  clearTimeout(rest)
  rest = window.setTimeout(park, 250)
  const run = [...waiting]
  waiting.clear()
  run.forEach((f) => f())
  window.dispatchEvent(new Event('rafeeds:still'))
}
const at = (x: number) => 'translate3d(' + x + 'px, 0, 0)'
/** Menggeser halaman yang tampil dan pasangannya bersamaan. way 0 berarti kembali ke tempat semula. */
function run(from: HTMLElement, to: HTMLElement | undefined, side: number, offset: number, way: number) {
  const width = span(),
    options: KeyframeAnimationOptions = {
      duration: offset ? 260 : 300,
      easing: offset ? ease : 'cubic-bezier(0.3, 0.2, 0.1, 1)',
      fill: 'both',
    }
  const moves = [from.animate({ transform: [at(offset), at(-way * width)] }, options)]
  if (to)
    moves.push(to.animate({ transform: [at(offset + side * width), at(way ? 0 : side * width)] }, options))
  document.documentElement.dataset.slide = way < 0 ? 'prev' : way ? 'next' : 'batal'
  const mine: Move = {
    landed: !way,
    over: false,
    end() {
      mine.over = true
      if (!mine.landed || move !== mine) return
      move = undefined
      moves.forEach((m) => m.cancel())
      from.style.transform = ''
      if (to) to.style.transform = ''
      for (const el of [from, to]) if (el && el !== on) put(el, 'off')
      delete document.documentElement.dataset.slide
      still()
    },
  }
  move = mine
  if (!offset) {
    // Halaman tujuan digambar dulu di posisi awal. Tanpa ini beberapa frame pertama terlewat.
    moves.forEach((m) => m.pause())
    requestAnimationFrame(() => requestAnimationFrame(() => !mine.over && moves.forEach((m) => m.play())))
  }
  moves[0].finished.then(mine.end).catch(() => {})
  setTimeout(() => {
    if (move !== mine) return
    mine.landed = true
    mine.end()
  }, 1500)
}
/** Dipanggil begitu alamat berganti, sebelum layar digambar. */
export function land(id: string) {
  const next = document.querySelector<HTMLElement>('main[data-page="' + CSS.escape(id) + '"]')
  if (!next) return
  if (move?.landed) move.end()
  const from = on?.isConnected ? on : undefined,
    start = pending
  pending = undefined
  if (next !== from) {
    if (from) {
      tops.set(from, scrollY)
      const tucked = from.hasAttribute('data-tucked')
      put(from, start || (move && !move.landed) ? 'side' : 'off')
      from.toggleAttribute('data-tucked', tucked && from.dataset.at === 'side')
    }
    put(next, 'on')
    on = next
    if (tabs.includes(next.dataset.path!)) {
      window.scrollTo({ top: tops.get(next) ?? 0, behavior: 'instant' })
      next.focus({ preventScroll: true })
    }
    if (start && from) run(from, next, start.way, start.offset, start.way)
  }
  if (move) {
    move.landed = true
    if (move.over) move.end()
  } else still()
}
export function slideTo(from: string, to: string, go: () => void, offset = 0) {
  if (move && !move.landed) return
  move?.end()
  const a = tabs.indexOf(from),
    b = tabs.indexOf(to)
  heads.forEach((f) => f(to))
  if (a < 0 || b < 0 || a === b || !slides() || !on) return go()
  const way = b > a ? 1 : -1,
    next = find(to)
  on.querySelectorAll('video').forEach((v) => v.pause())
  if (!next) {
    pending = { way, offset, path: to }
    const mine = pending
    // Navigasi yang tidak jadi terpasang tidak boleh meninggalkan tanda.
    setTimeout(() => {
      if (pending !== mine) return
      pending = undefined
      if (on) on.style.transform = ''
      still()
    }, 1500)
    return go()
  }
  put(next, 'side')
  run(on, next, way, offset, way)
  // Geseran sudah berjalan di kompositor sebelum React mulai bekerja.
  requestAnimationFrame(() => setTimeout(go))
}
/** False selama halaman masih bergeser atau belum dibuka. Dipakai untuk menunda pekerjaan berat. */
export function useArrived(live = true) {
  const [arrived, set] = useState(() => live && !isSliding())
  useEffect(() => {
    if (arrived || !live) return
    const done = () => startTransition(() => set(true))
    if (!isSliding()) return done()
    waiting.add(done)
    return () => void waiting.delete(done)
  }, [arrived, live])
  return arrived
}
/** Halaman dan tetangganya mengikuti jari. Dibuat baru untuk setiap geseran. */
export function sideDrag(path: string, go: (to: string) => void) {
  const index = tabs.indexOf(path)
  if (move?.landed) move.end()
  const page = move || pending ? undefined : on,
    width = span(),
    moves = slides()
  let side = 0,
    mate: HTMLElement | undefined
  return {
    move(dx: number) {
      if (!page || !moves) return
      const way = dx < 0 ? 1 : -1,
        to = tabs[index + way]
      if (way !== side) {
        if (mate) put(mate, 'off')
        mate = undefined
        side = way
        if (to && !find(to)) summon(to)
      }
      if (to && !mate && (mate = find(to))) put(mate, 'side')
      const x = to ? dx : dx * 0.22
      page.style.transform = at(x)
      if (mate) mate.style.transform = at(x + way * width)
    },
    end(dx: number, speed: number) {
      if (!page) return
      const way = dx < 0 ? 1 : -1,
        to = tabs[index + way]
      if (to && (Math.abs(dx) > width * 0.24 || (Math.abs(speed) > 0.45 && speed * dx > 0)))
        return slideTo(path, to, () => go(to), dx)
      if (!moves) return
      if (dx) run(page, mate, side, to ? dx : dx * 0.22, 0)
      else {
        page.style.transform = ''
        if (mate) put(mate, 'off')
      }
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
