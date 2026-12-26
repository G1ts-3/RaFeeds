import { useSyncExternalStore } from 'react'
/** Nilai bersama yang hanya menggambar ulang komponen yang memakai bagian yang berubah. */
export class Store<T> {
  private listeners = new Set<() => void>()
  constructor(public value: T) {}
  set(value: T) {
    if (value === this.value) return
    this.value = value
    this.listeners.forEach((l) => l())
  }
  subscribe = (l: () => void) => {
    this.listeners.add(l)
    return () => void this.listeners.delete(l)
  }
}
export const usePick = <T, R>(store: Store<T>, pick: (value: T) => R) =>
  useSyncExternalStore(store.subscribe, () => pick(store.value))
