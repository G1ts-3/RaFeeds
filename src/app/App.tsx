import { lazy, Suspense, useEffect, useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, useLocation, useNavigate } from 'react-router'
import {
  Home,
  Compass,
  Clapperboard,
  Bookmark,
  Settings,
  LogOut,
  ShieldCheck,
  Play,
  RefreshCw,
  Sun,
  Moon,
  Monitor,
  Heart,
} from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { appName, useSession, isDrive, Session, useBack } from './session'
import type { Source } from '../data/db'
import { demo } from '../data/demo'
import { Feed, Continue, Detail } from '../features/feed'
import { Logo, Avatar, Dialog, Header, Empty } from '../ui/common'
const Player = lazy(() => import('../features/player'))
const Explore = lazy(() => import('../features/browse').then((m) => ({ default: m.Explore })))
const Library = lazy(() => import('../features/browse').then((m) => ({ default: m.Library })))
const Profile = lazy(() => import('../features/browse').then((m) => ({ default: m.Profile })))
const GoogleLogin = lazy(() => import('../features/google').then((m) => ({ default: m.GoogleLogin })))
const Sources = lazy(() => import('../features/google').then((m) => ({ default: m.Sources })))
const androidDemo = import.meta.env.MODE === 'android-demo'
const activeDrive =
  !androidDemo && import.meta.env.VITE_ENABLE_DRIVE === 'true' && !!import.meta.env.VITE_GOOGLE_CLIENT_ID
const navs = [
  ['/', 'Beranda', Home],
  ['/jelajah', 'Jelajah', Compass],
  ['/video', 'Video', Clapperboard],
  ['/koleksi', 'Koleksi', Bookmark],
] as const
interface InstallEvent extends Event {
  prompt: () => Promise<void>
}
let installer: InstallEvent | undefined
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installer = e as InstallEvent
})
function Welcome({
  start,
  connect,
  expired,
}: {
  start: () => void
  connect: (s: Source) => void
  expired: boolean
}) {
  const [show, set] = useState(false)
  return (
    <main className="welcome">
      <div className="welcomeContent">
        <div className="photos" aria-hidden="true">
          <img src="/demo/avatar0.webp" alt="" />
          <img src="/demo/cover.webp" alt="" />
          <img src="/demo/demo_ig_1.webp" fetchPriority="high" alt="" />
          <span className="sticker">
            <Heart fill="currentColor" />
          </span>
          <svg viewBox="0 0 60 54" className="rays">
            <path
              d="M5 27l19 9M26 7l10 18M53 8l-3 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <h1>
          <Logo />
        </h1>
        <p>
          {androidDemo
            ? 'Jelajahi foto dan video contoh langsung di HP, tanpa internet.'
            : expired
              ? 'Sambungkan lagi untuk melanjutkan.'
              : 'Lihat lagi foto dan video yang kamu simpan di Drive.'}
        </p>
        <div className="join">
          {!androidDemo && (
            <button className="primary" onClick={() => set(true)}>
              <svg
                width="22"
                height="21"
                viewBox="0 0 24 22"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
              >
                <path d="M8 2h8l7 12-4 6H5l-4-6zM8 2l7 12M16 2L5 20m4-6h14" />
              </svg>
              {expired ? 'Sambungkan kembali' : 'Sambungkan Drive'}
            </button>
          )}
          <button className={androidDemo ? 'primary' : 'action'} onClick={start}>
            <Play size={19} />
            Coba demo
          </button>
        </div>
        <Link className="privacyLink" to="/privasi">
          <ShieldCheck size={17} />
          Privasi dan data
        </Link>
      </div>
      {show && (
        <Dialog title="Sambungkan Drive" close={() => set(false)}>
          {activeDrive ? (
            <GoogleLogin connect={connect} />
          ) : (
            <>
              <p>
                Koneksi Google Drive belum diaktifkan untuk aplikasi ini. Kamu bisa menjelajahi data contoh
                tanpa masuk ke Google.
              </p>
              <details>
                <summary>Panduan konfigurasi lokal</summary>
                <p>
                  Salin .env.example ke .env.local, isi VITE_GOOGLE_CLIENT_ID dengan ID klien web Google, lalu
                  atur VITE_ENABLE_DRIVE=true. Daftarkan origin aplikasi di Google Cloud dan jalankan ulang
                  aplikasi.
                </p>
              </details>
              <button className="primary" onClick={start}>
                Coba demo
              </button>
            </>
          )}
        </Dialog>
      )}
    </main>
  )
}
function Privacy() {
  if (androidDemo)
    return (
      <main className="standalone">
        <Header title="Privasi dan data" back />
        <div className="sheet">
          <h2>Demo offline</h2>
          <p>
            Semua gambar dan video contoh sudah ada di aplikasi. Versi ini tidak mengakses internet, Google
            Drive, atau galeri HP.
          </p>
          <p>
            Favorit, riwayat dan pengaturan tersimpan di HP ini. Pilih Hapus data demo di Pengaturan untuk
            menghapusnya.
          </p>
        </div>
      </main>
    )
  return (
    <main className="standalone">
      <Header title="Privasi dan data" back />
      <div className="sheet">
        <h2>Arsip pribadi</h2>
        <p>
          {appName} membaca metadata, foto, dan video dari sumber Google Drive yang kamu pilih. Izin
          drive.file secara teknis juga mendukung perubahan file. Aplikasi ini hanya membaca arsip. Demo
          memakai contoh fiktif lokal.
        </p>
        <h2>Di perangkat ini</h2>
        <p>
          Indeks, preferensi, favorit, simpanan, dan riwayat berada di penyimpanan browser sampai kamu
          menghapusnya atau browser membersihkannya. Orang yang memakai profil browser yang sama mungkin bisa
          mengakses data lokal. Token Google hanya ada di memori sesi.
        </p>
        <h2>Keluar dan hapus data</h2>
        <p>
          Buka Pengaturan lalu pilih Keluar dari perangkat untuk menghapus data lokal akun aktif. Gunakan
          Hapus data demo untuk membersihkan contoh. File di Drive tetap ada. Untuk mencabut izin, buka bagian
          koneksi aplikasi pihak ketiga di Akun Google. Pencabutan bisa memengaruhi aplikasi lain dalam proyek
          yang sama.
        </p>
      </div>
    </main>
  )
}
function Preferences() {
  const { source, prefs, settings, saving, leave } = useSession()
  const [confirm, set] = useState(false),
    [canInstall, install] = useState(!!installer && !matchMedia('(display-mode: standalone)').matches)
  return (
    <>
      <Header title="Pengaturan" back />
      <div className="sheet settings">
        <h2>{source.name}</h2>
        <small role="status">{saving ? 'Menyimpan…' : 'Tersimpan di perangkat ini'}</small>
        <Link className="action" to="/pengaturan/sumber">
          Sumber dan sinkronisasi
        </Link>
        <h2>Tema</h2>
        <div className="row themes">
          {(
            [
              ['Sistem', Monitor],
              ['Terang', Sun],
              ['Gelap', Moon],
            ] as const
          ).map(([value, Icon]) => (
            <button
              className="action"
              key={value}
              aria-pressed={prefs.theme === value}
              onClick={() => settings({ theme: value })}
            >
              <Icon size={18} />
              {value}
            </button>
          ))}
        </div>
        <label className="row">
          <input
            type="checkbox"
            checked={prefs.saver}
            onChange={(e) => settings({ saver: e.target.checked })}
          />
          Hemat data
        </label>
        <small>Matikan putar otomatis dan muat video setelah diketuk.</small>
        {!androidDemo && (
          <details>
            <summary>Cara memasang {appName}</summary>
            <p>
              Di Android, buka menu Chrome dan pilih Instal aplikasi atau Tambahkan ke layar utama. Di iPhone
              atau iPad, buka Safari, ketuk Bagikan, Tambah ke Layar Utama, lalu Tambah. Di komputer, gunakan
              ikon instal di bilah alamat jika tersedia.
            </p>
          </details>
        )}
        {canInstall && (
          <button
            className="action"
            onClick={() => {
              void installer?.prompt()
              installer = undefined
              install(false)
            }}
          >
            Pasang {appName}
          </button>
        )}
        <Link className="link" to="/privasi">
          <ShieldCheck size={18} />
          Privasi dan data
        </Link>
        {!isDrive(source) && (
          <button className="action" onClick={() => leave(false)}>
            Keluar demo
          </button>
        )}
        <button className="link danger" onClick={() => set(true)}>
          {isDrive(source) ? 'Keluar dari perangkat' : 'Hapus data demo'}
        </button>
        {confirm && (
          <Dialog title="Hapus data perangkat ini?" close={() => set(false)}>
            <p>
              Indeks, favorit, progres, dan pengaturan lokal untuk akun ini akan hilang. File di Drive tetap
              ada.
            </p>
            <button className="primary" onClick={() => leave(true)}>
              Hapus data dan keluar
            </button>
            <button className="action" onClick={() => set(false)}>
              Batal
            </button>
          </Dialog>
        )}
      </div>
    </>
  )
}
function SourcePage() {
  const { source, sync, busy } = useSession()
  return (
    <>
      <Header title="Sumber" back />
      {isDrive(source) ? (
        <Sources />
      ) : (
        <div className="sheet">
          <h2>Data contoh</h2>
          <p>11 file lokal · 8 postingan · 6 kanal</p>
          <p>Demo ini berjalan tanpa akses Google Drive.</p>
          <button className="action" disabled={!!busy} onClick={() => sync()}>
            <RefreshCw size={18} />
            Periksa pembaruan
          </button>
        </div>
      )}
    </>
  )
}
function Shell() {
  const { channels, source, leave, busy, memory } = useSession()
  const loc = useLocation(),
    back = useBack(),
    path = loc.pathname
  const [, kind, id] = path.split('/')
  const full = ['video', 'story', 'live'].includes(kind)
  useLayoutEffect(() => {
    const key = 'scroll:' + loc.key
    const old = memory.get(key) as { y: number; index: number; anchor?: string; delta?: number } | undefined
    const root = document.querySelector('main')!
    let done = false
    const restore = () => {
      const elements = Array.from(root.querySelectorAll<HTMLElement>('article'))
      const anchor = elements.find((a) => a.dataset.post === old?.anchor)
      if (old?.anchor && !anchor) return
      if (!done && root.querySelector('button,a')) {
        done = true
        if (old?.index !== undefined && old.index >= 0)
          root
            .querySelectorAll<HTMLElement>('button,a,input,select')
            .item(old.index)
            ?.focus({ preventScroll: true })
        else root.focus({ preventScroll: true })
      }
      window.scrollTo(
        0,
        anchor ? anchor.getBoundingClientRect().top + scrollY - (old?.delta ?? 0) : (old?.y ?? 0),
      )
    }
    restore()
    const observer = new ResizeObserver(restore)
    observer.observe(root)
    const limit = setTimeout(() => observer.disconnect(), 900)
    const stop = () => observer.disconnect()
    window.addEventListener('touchstart', stop)
    window.addEventListener('wheel', stop)
    window.addEventListener('keydown', stop)
    return () => {
      clearTimeout(limit)
      stop()
      window.removeEventListener('touchstart', stop)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('keydown', stop)
      const anchor = Array.from(root.querySelectorAll<HTMLElement>('article')).find(
        (el) => el.getBoundingClientRect().bottom > 50,
      )
      memory.set(key, {
        y: window.scrollY,
        anchor: anchor?.dataset.post,
        delta: anchor?.getBoundingClientRect().top,
        index: Array.from(root.querySelectorAll('button,a,input,select')).indexOf(document.activeElement!),
      })
    }
  }, [loc.key, memory])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && path !== '/' && !document.querySelector('dialog[open]')) back()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [back, path])
  let view
  if (full) view = <Player kind={kind} id={id} />
  else
    switch (path) {
      case '/':
        view = <Feed />
        break
      case '/jelajah':
        view = <Explore />
        break
      case '/koleksi':
        view = <Library />
        break
      case '/pengaturan':
        view = <Preferences />
        break
      case '/pengaturan/sumber':
        view = <SourcePage />
        break
      default:
        view = kind === 'kreator' ? <Profile id={id} /> : kind === 'post' ? <Detail id={id} /> : <Empty />
    }
  return (
    <div className={full ? 'immersive' : 'shell'}>
      {!full && kind !== 'post' && (
        <nav>
          <Link className="navBrand" to="/">
            <Logo />
          </Link>
          {navs.map(([url, label, Icon]) => (
            <NavLink
              to={url}
              key={url}
              aria-label={label}
              onClick={() => {
                if (path === url && scrollY > 0) {
                  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
                  window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
                }
              }}
            >
              <Icon />
              <span>{label}</span>
            </NavLink>
          ))}
          <div className="navFoot">
            <NavLink to="/pengaturan" aria-label="Pengaturan">
              <Settings />
              <span>Pengaturan</span>
            </NavLink>
            {!isDrive(source) && (
              <button aria-label="Keluar demo" onClick={() => leave(false)}>
                <LogOut />
                <span>Keluar demo</span>
              </button>
            )}
          </div>
        </nav>
      )}
      <main tabIndex={-1} className="main" key={loc.key}>
        {busy && (
          <div className="status" role="status">
            {busy}
          </div>
        )}
        {view}
      </main>
      {!full && kind !== 'post' && (
        <aside>
          <Continue compact />
          <h2>Kreator terbaru</h2>
          {channels.slice(0, 6).map((c) => (
            <Link key={c.id} className="author" to={'/kreator/' + c.id}>
              <Avatar c={c} />
              <span>
                <b>{c.name}</b>
                <small>
                  @{c.handle} · {c.count} arsip
                </small>
              </span>
            </Link>
          ))}
          <Link className="privacyLink" to="/privasi">
            <ShieldCheck size={16} />
            Privasi dan data
          </Link>
        </aside>
      )}
    </div>
  )
}
export default function App() {
  const loc = useLocation(),
    nav = useNavigate()
  const [source, setSource] = useState<Source>(),
    [message, setMessage] = useState(''),
    [online, setOnline] = useState(navigator.onLine)
  const [restoring, restore] = useState(sessionStorage.getItem('mode') === 'demo')
  const toast = useRef(0),
    epoch = useRef(0)
  const {
    needRefresh: [update, show],
    updateServiceWorker,
  } = useRegisterSW()
  const notify = useCallback((s: string) => {
    setMessage(s)
    clearTimeout(toast.current)
    toast.current = window.setTimeout(() => setMessage(''), 3500)
  }, [])
  const leave = useCallback(
    (erase: boolean, expired = false) => {
      epoch.current++
      if (expired) sessionStorage.setItem('mode', 'locked')
      else sessionStorage.removeItem('mode')
      if (source) void source.close(erase).catch(() => notify('Tutup tab lain lalu coba hapus data lagi.'))
      setSource(undefined)
      document.documentElement.dataset.theme = 'Sistem'
      setMessage('')
      nav('/mulai', { replace: true })
    },
    [source, nav, notify],
  )
  const start = useCallback(
    async (resume = false) => {
      const now = ++epoch.current
      try {
        const next = await demo(now)
        if (now !== epoch.current) return
        setSource(next)
        sessionStorage.setItem('mode', 'demo')
        if (!resume) nav('/', { replace: true })
      } catch {
        sessionStorage.removeItem('mode')
        notify('Penyimpanan lokal tidak tersedia. Izinkan penyimpanan browser dan coba lagi.')
      } finally {
        restore(false)
      }
    },
    [nav, notify],
  )
  const first = useRef(start)
  useEffect(() => {
    document.title = appName
    if (sessionStorage.getItem('mode') === 'demo') void first.current(true)
  }, [])
  useEffect(() => {
    const status = () => setOnline(navigator.onLine),
      blocked = () => notify('Tutup tab lain agar penyimpanan dapat diperbarui.')
    const expire = () => {
      if (source && isDrive(source)) leave(false, true)
    }
    const bc = 'BroadcastChannel' in window ? new BroadcastChannel('rafeeds-session') : null
    if (bc) bc.onmessage = expire
    const pageshow = (e: PageTransitionEvent) => {
      if (e.persisted) expire()
      requestAnimationFrame(() => (document.body.style.visibility = ''))
    }
    const pagehide = (e: PageTransitionEvent) => {
      if (e.persisted && source && isDrive(source)) document.body.style.visibility = 'hidden'
    }
    window.addEventListener('pagehide', pagehide)
    window.addEventListener('online', status)
    window.addEventListener('offline', status)
    window.addEventListener('rafeeds:blocked', blocked)
    window.addEventListener('rafeeds:expired', expire)
    window.addEventListener('pageshow', pageshow)
    return () => {
      bc?.close()
      window.removeEventListener('pagehide', pagehide)
      window.removeEventListener('online', status)
      window.removeEventListener('offline', status)
      window.removeEventListener('rafeeds:blocked', blocked)
      window.removeEventListener('rafeeds:expired', expire)
      window.removeEventListener('pageshow', pageshow)
    }
  }, [source, leave, notify])
  const connect = (s: Source) => {
    sessionStorage.setItem('mode', 'locked')
    setSource(s)
    const hasRoots = 'roots' in s && Array.isArray((s as { roots?: string[] }).roots) && (s as { roots: string[] }).roots.length > 0
    nav(hasRoots ? '/' : '/pengaturan/sumber', { replace: true })
  }
  return (
    <Suspense fallback={<div className="empty">Memuat…</div>}>
      {!online && !androidDemo && (
        <div className="status">
          Kamu sedang offline. <button onClick={() => location.reload()}>Coba lagi</button>
        </div>
      )}
      {loc.pathname === '/privasi' ? (
        <Privacy />
      ) : restoring ? null : source ? (
        <Session source={source} leave={leave} notify={notify}>
          {loc.pathname === '/mulai' ? <Navigate replace to="/" /> : <Shell key={loc.key} />}
        </Session>
      ) : loc.pathname !== '/mulai' ? (
        <Navigate replace to="/mulai" />
      ) : (
        <Welcome
          start={() => start()}
          connect={connect}
          expired={sessionStorage.getItem('mode') === 'locked'}
        />
      )}
      {update && (
        <div className="update">
          Versi baru siap.
          <button
            onClick={() => {
              document.querySelector('video')?.pause()
              void updateServiceWorker(true)
            }}
          >
            Perbarui sekarang
          </button>
          <button onClick={() => show(false)}>Nanti</button>
        </div>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </Suspense>
  )
}
