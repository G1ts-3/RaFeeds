import { useEffect, useRef, useState, type RefObject } from 'react'
import { ImageOff, Film, Play, ExternalLink } from 'lucide-react'
import { useSession } from '../app/session'
import type { Source } from '../data/db'
import { video, type Asset, type Channel, type Post } from '../domain/model'

const avatarCache = new WeakMap<Source, Map<string, Promise<string>>>()

async function makeAvatarThumb(source: Source, asset: Asset): Promise<string> {
  const lease = await source.open(asset, source.signal, false)
  try {
    if (typeof createImageBitmap === 'function') {
      const res = await fetch(lease.src)
      const blob = await res.blob()
      const bmp = await createImageBitmap(blob)
      try {
        const size = 160
        const scale = Math.max(size / bmp.width, size / bmp.height)
        const w = bmp.width * scale
        const h = bmp.height * scale
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h)
          const thumb = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/webp', 0.82),
          )
          if (thumb) {
            const url = URL.createObjectURL(thumb)
            source.signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
            return url
          }
        }
      } finally {
        bmp.close()
      }
    }
    const copy = await (await fetch(lease.src)).blob()
    const url = URL.createObjectURL(copy)
    source.signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
    return url
  } finally {
    lease.dispose()
  }
}

export function useAvatar(channel: Channel) {
  const { source } = useSession()
  const asset = channel.avatarAsset
  const key = asset ? asset.id + ':' + asset.version : ''
  const [state, setState] = useState<{ key: string; src: string }>({ key: '', src: '' })
  useEffect(() => {
    if (channel.avatar || !asset || source.signal.aborted) return
    let map = avatarCache.get(source)
    if (!map) {
      map = new Map()
      avatarCache.set(source, map)
    }
    let job = map.get(key)
    if (!job) {
      job = makeAvatarThumb(source, asset)
      job.catch(() => map!.delete(key))
      map.set(key, job)
    }
    let active = true
    job
      .then((url) => {
        if (active && !source.signal.aborted) setState({ key, src: url })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [source, channel.avatar, asset, key])
  return channel.avatar || (state.key === key ? state.src : undefined)
}
export function useMedia(asset: Asset | undefined, enabled = true, preview = false) {
  const { source } = useSession()
  const [state, set] = useState<{ src?: string; error?: string; key?: string }>({})
  const key = asset && JSON.stringify([asset.id, asset.version, preview])
  useEffect(() => {
    if (!asset || !enabled) return
    const controller = new AbortController()
    let release: (() => void) | undefined
    source
      .open(asset, controller.signal, preview)
      .then((lease) => {
        if (controller.signal.aborted) {
          lease.dispose()
          return
        }
        release = lease.dispose
        set({ src: lease.src, key })
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          set({ error: e instanceof Error ? e.message : 'Media tidak tersedia.', key })
      })
    return () => {
      controller.abort()
      release?.()
    }
  }, [source, asset, enabled, preview, key])
  return state.key === key && enabled ? state : {}
}
export function useVisible(ref: RefObject<HTMLElement | null>, visible?: () => void) {
  useEffect(() => {
    const el = ref.current
    if (!el || !visible) return
    let timer = 0
    const reset = () => {
      clearTimeout(timer)
      timer = 0
    }
    const check = () => {
      const r = el.getBoundingClientRect()
      const portion = Math.min(innerHeight, r.bottom) - Math.max(0, r.top)
      if (document.hidden || portion < 0.6 * Math.min(innerHeight, r.height)) reset()
      else if (!timer) timer = window.setTimeout(visible, 2000)
    }
    check()
    window.addEventListener('scroll', check, { passive: true })
    document.addEventListener('visibilitychange', check)
    return () => {
      reset()
      window.removeEventListener('scroll', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [ref, visible])
}
export function MediaError({ a, error }: { a: Asset; error: string }) {
  const { source } = useSession()
  const [result, show] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  async function probe() {
    if (!source.probe) return
    const abort = new AbortController()
    active.current = abort
    show('Memeriksa akses?')
    try {
      await source.probe(a, abort.signal)
      show('Tiga rentang byte terbaca. Pemutaran internal belum diverifikasi.')
    } catch {
      if (!abort.signal.aborted)
        show('Rentang byte tidak dapat diverifikasi. Periksa izin, jaringan, atau CORS.')
    }
  }
  return (
    <div className="empty">
      <ImageOff />
      <span role="status">{error}</span>
      {a.link && (
        <a className="action" href={a.link} target="_blank" rel="noopener noreferrer">
          Buka di Drive
          <ExternalLink size={18} />
        </a>
      )}
      {source.probe &&
        video(a) &&
        (!result ? (
          <button className="action" onClick={probe}>
            Uji akses Range
          </button>
        ) : (
          <span role="status">{result}</span>
        ))}
    </div>
  )
}
export function Picture({ post, index = 0, tile = false }: { post: Post; index?: number; tile?: boolean }) {
  const a = post.assets[index],
    clip = video(a)
  const ref = useRef<HTMLSpanElement>(null),
    [near, setNear] = useState(!!a.local),
    [broken, setBroken] = useState(false)
  const { prefs } = useSession()
  const preview = clip || tile
  const allowed =
    !!a.local ||
    (!(clip && !a.preview) && (!prefs.saver || !!a.preview || location.pathname.startsWith('/post/')))
  useEffect(() => {
    if (a.local) return
    const watch = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '180px' })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [a])
  const { src, error } = useMedia(
    a,
    near && allowed,
    preview || (!a.local && !location.pathname.startsWith('/post/')),
  )
  const desc =
    (clip ? 'Video ' : 'Foto ') + (index + 1) + ' dari ' + post.assets.length + ', @' + post.channel.handle
  return (
    <span ref={ref} className="picture">
      {src && !broken ? (
        <img
          className={tile ? 'cover' : ''}
          alt={desc}
          src={src}
          onError={() => setBroken(true)}
          decoding="async"
          loading={tile ? 'lazy' : 'eager'}
          fetchPriority={tile ? 'auto' : 'high'}
        />
      ) : (
        <span className="empty">
          {clip ? <Film /> : <ImageOff />}
          {!tile &&
            (error ||
              (broken ? 'Format ini belum bisa ditampilkan.' : !allowed ? 'Ketuk untuk membuka' : 'Memuat…'))}
        </span>
      )}
      {clip && !tile && (
        <span className="playBadge">
          <Play fill="white" />
        </span>
      )}
    </span>
  )
}
