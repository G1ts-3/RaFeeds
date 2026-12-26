import { useSyncExternalStore } from 'react'
import { current as page, isSliding } from './swipe'
// Hanya satu video di Beranda yang berputar: yang paling dekat dengan tengah layar.
type Entry = { el: HTMLElement; set: (on: boolean) => void; prepare: () => void }
const entries = new Set<Entry>()
let current: Entry | undefined,
  timer = 0
function choose(next?: Entry) {
  if (current === next) return
  current?.set(false)
  current = next
  next?.set(true)
}
function shown(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  return {
    r,
    ratio: (Math.min(innerHeight, r.bottom) - Math.max(0, r.top)) / Math.min(innerHeight, r.height),
  }
}
function pick() {
  // Pemilihan diulang setelah halaman berhenti bergeser.
  if (isSliding()) return
  if (document.hidden || document.querySelector('.lightbox, .peek, dialog[open]')) return choose()
  let best: Entry | undefined,
    near = Infinity
  for (const e of entries) {
    // Halaman menu lain tetap terpasang, tetapi videonya tidak boleh berputar.
    if (!page()?.contains(e.el)) continue
    const { r, ratio } = shown(e.el),
      gap = Math.abs((r.top + r.bottom) / 2 - innerHeight / 2)
    if (ratio >= 0.55 && gap < near) {
      best = e
      near = gap
    }
  }
  choose(best)
}
export function refocus() {
  clearTimeout(timer)
  timer = window.setTimeout(pick, 140)
}
function scrolled() {
  if (current && shown(current.el).ratio < 0.35) choose()
  refocus()
}
export function trackFocus(entry: Entry) {
  if (!entries.size) {
    window.addEventListener('scroll', scrolled, { passive: true })
    window.addEventListener('rafeeds:still', pick)
    document.addEventListener('visibilitychange', pick)
  }
  entries.add(entry)
  refocus()
  return () => {
    entries.delete(entry)
    if (current === entry) choose()
    if (entries.size) return
    clearTimeout(timer)
    window.removeEventListener('scroll', scrolled)
    window.removeEventListener('rafeeds:still', pick)
    document.removeEventListener('visibilitychange', pick)
  }
}
/** Dua video setelah yang sedang berputar disiapkan lebih dulu. */
export function prepareAfter(el: HTMLElement) {
  const top = el.getBoundingClientRect().top
  ;[...entries]
    .map((e) => ({ e, top: e.el.getBoundingClientRect().top }))
    .filter((v) => v.top > top)
    .sort((a, b) => a.top - b.top)
    .slice(0, 2)
    .forEach((v) => v.e.prepare())
}
let muted = true
const listeners = new Set<() => void>()
export function setMuted(value: boolean) {
  muted = value
  listeners.forEach((l) => l())
}
/** Pilihan suara dipakai bersama oleh Beranda dan pemutar. */
export const useMuted = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => muted,
  )
