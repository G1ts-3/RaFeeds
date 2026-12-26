import { useEffect, useSyncExternalStore } from 'react'
import { androidApp } from '../data/android'
type Way = 'landscape' | 'portrait' | 'auto'
type Lockable = ScreenOrientation & { lock?: (way: string) => Promise<void> }
const orientation = screen.orientation as Lockable | undefined
/** Tombol putar layar hanya ada di perangkat yang bisa memenuhinya. */
export const turnable =
  androidApp ||
  (matchMedia('(pointer: coarse)').matches &&
    !!orientation?.lock &&
    !!document.documentElement.requestFullscreen)
let held = false
export async function turn(way: Way) {
  if (way === 'auto' && !held) return
  held = way !== 'auto'
  if (androidApp) {
    await fetch('/screen/' + way, { cache: 'no-store' })
    return
  }
  if (way === 'auto') {
    orientation?.unlock()
    if (document.fullscreenElement) await document.exitFullscreen()
    return
  }
  // Browser hanya mengizinkan putaran saat layar penuh.
  if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
  await orientation!.lock!(way)
}
const flat = matchMedia('(orientation: landscape)')
export const useFlat = () =>
  useSyncExternalStore(
    (change) => {
      flat.addEventListener('change', change)
      return () => flat.removeEventListener('change', change)
    },
    () => flat.matches,
  )
/** Putaran yang dipilih hanya berlaku selama pemutar terbuka. */
export function useUpright(live: boolean) {
  useEffect(() => {
    if (live) return () => void turn('auto').catch(() => {})
  }, [live])
}
