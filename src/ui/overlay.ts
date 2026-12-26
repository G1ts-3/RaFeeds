import { useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { refocus } from './focus'
/** Lapisan di atas halaman. Tombol kembali HP menutupnya tanpa meninggalkan halaman di bawahnya. */
export function useOverlay(close: () => void) {
  const nav = useNavigate(),
    next = useRef<{ to: string; state?: unknown }>(undefined),
    done = useRef(close)
  done.current = close
  useEffect(() => {
    if (!window.history.state?.overlay)
      window.history.pushState({ ...window.history.state, overlay: true }, '')
    const pop = () => {
      done.current()
      if (next.current) nav(next.current.to, { state: next.current.state })
    }
    window.addEventListener('popstate', pop)
    refocus()
    return () => {
      window.removeEventListener('popstate', pop)
      refocus()
    }
  }, [nav])
  /** Menutup lapisan, lalu membuka halaman lain bila diminta. */
  return useCallback((to?: string, state?: unknown) => {
    if (to) next.current = { to, state }
    window.history.back()
  }, [])
}
