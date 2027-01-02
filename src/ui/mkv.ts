import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react'
import { useCore } from '../app/session'
import type { Asset } from '../domain/model'
import type { MkvState } from '../data/db'

type Options = {
  enabled: boolean
  muted: boolean
  playing?: boolean
  visible?: boolean
  peek?: boolean
  fill?: boolean
  from?: number
}

/** Menempatkan permukaan dekoder Android di bawah kendali halaman dan gestur RaFeeds. */
export function useMkvSurface(a: Asset, box: RefObject<HTMLDivElement | null>, options: Options) {
  const { source } = useCore()
  const refresh = useRef<() => void>(() => {})
  const openSurface = source.mkvSurface
  const control = useRef<Awaited<ReturnType<NonNullable<typeof openSurface>>>>(undefined)
  const lastSeek = useRef(0)
  const [state, setState] = useState<{ id: string; value: MkvState }>()
  const [foreground, setForeground] = useState(!document.hidden)
  useEffect(() => {
    const visibility = () => setForeground(!document.hidden)
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [])
  const enabled = foreground && options.enabled
  const current = useEffectEvent(() => ({ a, ...options }))
  useEffect(() => {
    const element = box.current
    if (!openSurface || !enabled || !element) return
    const abort = new AbortController()
    const poll = !current().peek
    const initial = Math.max(0, Math.round((current().from ?? 0) * 1000))
    let last = '',
      frame = 0,
      starting = false,
      busy = false
    const measure = () => {
      const r = element.getBoundingClientRect()
      const flags = current()
      const covered = Array.from(
        document.querySelectorAll('dialog[open], [role="dialog"][aria-modal="true"]'),
      ).some((dialog) => !dialog.contains(element) && dialog.getClientRects().length > 0)
      // WebView bisa melaporkan rect desimal yang sedikit lebih lebar dari viewport bilangan bulat.
      const x = Math.max(0, Math.round(r.left))
      const y = Math.max(0, Math.round(r.top))
      const w = Math.min(innerWidth, Math.round(r.right)) - x
      const h = Math.min(innerHeight, Math.round(r.bottom)) - y
      const shown =
        flags.visible !== false &&
        !covered &&
        !document.hidden &&
        w > 0 &&
        h > 0 &&
        r.left >= -4 &&
        r.top >= -4 &&
        r.right <= innerWidth + 4 &&
        r.bottom <= innerHeight + 4
      const bounds = new URLSearchParams({
        x: String(x),
        y: String(y),
        w: shown ? String(w) : '0',
        h: shown ? String(h) : '0',
        vw: String(innerWidth),
        muted: flags.muted ? '1' : '0',
        playing: flags.playing === false ? '0' : '1',
        peek: flags.peek ? '1' : '0',
        fill: flags.fill ? '1' : '0',
      })
      if (bounds.toString() === last) return
      if (control.current) {
        last = bounds.toString()
        control.current.place(bounds)
      } else if (!starting && shown) {
        starting = true
        last = bounds.toString()
        bounds.set('from', String(initial))
        openSurface(flags.a, bounds, abort.signal)
          .then((surface) => {
            if (abort.signal.aborted) return
            control.current = surface
            measure()
          })
          .catch((error) => {
            if (!abort.signal.aborted && poll)
              setState({
                id: a.id,
                value: {
                  time: 0,
                  duration: 0,
                  ready: false,
                  buffering: false,
                  ended: false,
                  error: error instanceof Error ? error.message : 'Video MKV tidak bisa dibuka.',
                },
              })
          })
      }
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    refresh.current = schedule
    const watch = new ResizeObserver(schedule)
    watch.observe(element)
    const modals = new MutationObserver(schedule)
    modals.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'aria-modal'],
    })
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('transitionend', schedule, true)
    window.addEventListener('animationend', schedule, true)
    document.addEventListener('visibilitychange', measure)
    const timer = window.setInterval(async () => {
      const surface = control.current
      if (!surface || busy || document.hidden) return
      busy = true
      const seekAtPoll = lastSeek.current
      try {
        const status = await surface.state()
        if (!abort.signal.aborted && status) {
          if (seekAtPoll === lastSeek.current) setState({ id: a.id, value: status })
          if (!poll && status.error) clearInterval(timer)
        }
      } catch {
        if (!poll) clearInterval(timer)
      } finally {
        busy = false
      }
    }, poll ? 400 : 500)
    schedule()
    return () => {
      abort.abort()
      control.current = undefined
      clearInterval(timer)
      cancelAnimationFrame(frame)
      watch.disconnect()
      modals.disconnect()
      window.removeEventListener('resize', schedule)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('transitionend', schedule, true)
      window.removeEventListener('animationend', schedule, true)
      document.removeEventListener('visibilitychange', measure)
      refresh.current = () => {}
    }
  }, [a.id, a.version, box, enabled, openSurface])
  useEffect(() => refresh.current(), [options.muted, options.playing, options.visible, options.fill])
  return {
    state: enabled && state?.id === a.id ? state.value : undefined,
    seek: (seconds: number) => {
      const surface = control.current
      if (!surface) return
      lastSeek.current++
      setState((prev) =>
        prev?.id === a.id ? { id: a.id, value: { ...prev.value, time: seconds, ended: false } } : prev,
      )
      surface.seek(seconds)
    },
  }
}
