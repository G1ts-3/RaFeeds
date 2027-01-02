import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react'
import { useLocation } from 'react-router'
import { ImageOff, Film, Music, Play, ExternalLink } from 'lucide-react'
import { useCore, useFace } from '../app/session'
import type { Source } from '../data/db'
import { faceKey, faceUrl } from '../data/faces'
import { audio, channelLabel, matroska, video, type Asset, type Channel, type Post } from '../domain/model'

const avatarCache = new WeakMap<Source, Map<string, Promise<string>>>()

async function makeAvatarThumb(source: Source, asset: Asset): Promise<string> {
  const lease = await source.open(asset, source.signal, !!source.direct, 192)
  if (source.direct) return lease.src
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

/** Foto pilihan pengguna dipotong persegi dan dikecilkan sebelum disimpan di perangkat. */
export async function makeFace(file: File) {
  const bmp = await createImageBitmap(file)
  try {
    const side = Math.min(bmp.width, bmp.height),
      canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    canvas
      .getContext('2d')!
      .drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 256, 256)
    return canvas.toDataURL('image/webp', 0.85)
  } finally {
    bmp.close()
  }
}
export function useAvatar(channel: Channel) {
  const { source, prefs } = useCore()
  const version = useFace(faceKey(channel))
  const face = prefs.faces?.[channel.id] ?? (version ? faceUrl(channel, version) : undefined)
  const found = channel.avatarAsset
  // Cuplikan video hanya tersedia lewat pratinjau Drive di aplikasi Android.
  const asset = found && (source.direct || !video(found)) ? found : undefined
  const key = asset ? asset.id + ':' + asset.version : ''
  const [state, setState] = useState<{ key: string; src: string }>({ key: '', src: '' })
  useEffect(() => {
    if (face || channel.avatar || !asset || source.signal.aborted) return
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
  }, [source, face, channel.avatar, asset, key])
  return face || channel.avatar || (state.key === key ? state.src : undefined)
}
export function useMedia(
  asset: Asset | undefined,
  enabled = true,
  preview = false,
  width?: number,
): { src?: string; error?: string; nativeMkv?: boolean } {
  const { source } = useCore()
  const [state, set] = useState<{ src?: string; error?: string; key?: string }>({})
  const nativeMkv = !preview && asset?.mime === matroska && !!source.mkvSurface
  // Membaca ulang indeks membuat objek baru. Pertahankan aliran bila sumber dan versi masih sama.
  const current = useEffectEvent(() => asset)
  const key =
    asset &&
    JSON.stringify([
      asset.id,
      asset.version,
      asset.mime,
      asset.size,
      asset.longForm,
      preview && asset.preview,
      asset.local,
      preview,
      width,
    ])
  useEffect(() => {
    const asset = current()
    if (!asset || !enabled || nativeMkv) return
    const controller = new AbortController()
    let release: (() => void) | undefined
    source
      .open(asset, controller.signal, preview, width)
      .then((lease) => {
        if (controller.signal.aborted) {
          lease.dispose()
          return
        }
        release = lease.dispose
        // Halaman yang ditampilkan lagi memakai alamat yang sama, jadi tidak perlu digambar ulang.
        set((old) => (old.key === key && old.src === lease.src ? old : { src: lease.src, key }))
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          set({ error: e instanceof Error ? e.message : 'Media tidak tersedia.', key })
      })
    return () => {
      controller.abort()
      release?.()
    }
  }, [source, enabled, preview, width, key, nativeMkv])
  if (nativeMkv) return { nativeMkv }
  return state.key === key && enabled ? state : {}
}
export function useVisible(ref: RefObject<HTMLElement | null>, visible?: () => void) {
  useEffect(() => {
    const el = ref.current
    if (!el || !visible) return
    let timer = 0,
      shown = false
    const check = () => {
      clearTimeout(timer)
      timer = shown && !document.hidden ? window.setTimeout(visible, 2000) : 0
    }
    // Browser yang mengukur, jadi menggulir feed panjang tidak menghitung posisi tiap kartu.
    const watch = new IntersectionObserver(
      ([e]) => {
        const now = e.intersectionRect.height >= 0.6 * Math.min(innerHeight, e.boundingClientRect.height)
        if (now === shown) return
        shown = now
        check()
      },
      { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
    )
    watch.observe(el)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearTimeout(timer)
      watch.disconnect()
      document.removeEventListener('visibilitychange', check)
    }
  }, [ref, visible])
}
export function MediaError({ a, error }: { a: Asset; error: string }) {
  const { source } = useCore()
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
export function Picture({
  post,
  index = 0,
  tile = false,
  eager = false,
  full: wanted,
  onRatio,
}: {
  post: Post
  index?: number
  tile?: boolean
  eager?: boolean
  full?: boolean
  onRatio?: (ratio: number) => void
}) {
  const here = useLocation().pathname,
    full = wanted ?? here.startsWith('/post/')
  const a = post.assets[index],
    clip = video(a),
    sound = audio(a)
  const { prefs, source } = useCore(),
    direct = !!source.direct
  const ref = useRef<HTMLSpanElement>(null),
    [original, setOriginal] = useState(false),
    [shown, show] = useState(false),
    [near, setNear] = useState(!!a.local),
    [broken, setBroken] = useState(false)
  const preview = clip || tile
  const allowed = !!a.local || direct || (!(clip && !a.preview) && (!prefs.saver || !!a.preview || full))
  useEffect(() => {
    if (a.local || eager) return
    const watch = new IntersectionObserver(([e]) => setNear((v) => (direct && v) || e.isIntersecting), {
      rootMargin: direct ? '700px' : '180px',
    })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [a, direct, eager])
  const { src: found, error } = useMedia(
    a,
    (near || eager) && allowed && !sound,
    preview || (!a.local && !full),
    direct ? (tile ? 480 : full ? 2048 : 800) : undefined,
  )
  // Foto tanpa pratinjau di Drive dibuka dari file aslinya.
  const src = original ? '/drive/v3/files/' + a.id + '?alt=media' : found
  const desc =
    (sound ? 'Audio ' : clip ? 'Video ' : 'Foto ') +
    (index + 1) +
    ' dari ' +
    post.assets.length +
    ', ' +
    channelLabel(post.channel)
  return (
    <span ref={ref} className="picture">
      {sound ? (
        <span className="soundCover" role="img" aria-label={desc}>
          <Music />
          {!tile && <b>Audio</b>}
        </span>
      ) : src && !broken ? (
        <img
          className={(tile ? 'cover ' : '') + (direct ? (shown ? 'fade in' : 'fade') : '')}
          onLoad={(e) => {
            show(true)
            const img = e.currentTarget
            if (onRatio && img.naturalWidth > 0 && img.naturalHeight > 0)
              onRatio(img.naturalWidth / img.naturalHeight)
          }}
          alt={desc}
          src={src}
          onError={() => {
            if (direct && !clip && !original) setOriginal(true)
            else setBroken(true)
          }}
          decoding="async"
          loading={tile && !direct ? 'lazy' : 'eager'}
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
