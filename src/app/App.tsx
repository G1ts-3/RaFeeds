import {
  lazy,
  memo,
  startTransition,
  Suspense,
  useEffect,
  useCallback,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, type Location } from 'react-router'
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
import { appName, useSession, isDrive, Live, Session, useBack, warmRows } from './session'
import type { Source } from '../data/db'
import { demo } from '../data/demo'
import { drive, type Account } from '../data/drive'
import { androidApp, connectAndroid, forgetAndroid, type Connection } from '../data/android'
import { Feed, Continue, Detail, feedStep, storyLimit } from '../features/feed'
import { Update } from '../features/update'
import { GlassNav } from '../ui/nav'
import {
  land,
  onSummon,
  ownsSwipe,
  park,
  reduced,
  sideDrag,
  slides,
  slideTo,
  tabs,
  Track,
  whenStill,
} from '../ui/swipe'
import { Logo, Avatar, Dialog, Header, Empty, PlatformLabel, RefreshButton } from '../ui/common'
import { LaunchSplash } from '../ui/brand'
const loadPlayer = () => import('../features/player'),
  loadBrowse = () => import('../features/browse')
const Player = lazy(loadPlayer)
const Explore = lazy(() => loadBrowse().then((m) => ({ default: m.Explore })))
const Library = lazy(() => loadBrowse().then((m) => ({ default: m.Library })))
const Profile = lazy(() => loadBrowse().then((m) => ({ default: m.Profile })))
const GoogleLogin = lazy(() => import('../features/google').then((m) => ({ default: m.GoogleLogin })))
const Sources = lazy(() => import('../features/google').then((m) => ({ default: m.Sources })))
const AndroidLogin = lazy(() => import('../features/google').then((m) => ({ default: m.AndroidLogin })))
const androidDemo = import.meta.env.MODE === 'android-demo'
const activeDrive =
  androidApp ||
  (!androidDemo && import.meta.env.VITE_ENABLE_DRIVE === 'true' && !!import.meta.env.VITE_GOOGLE_CLIENT_ID)
const navs = [
  ['/', 'Beranda', Home],
  ['/jelajah', 'Jelajah', Compass],
  ['/video', 'Video', Clapperboard],
  ['/koleksi', 'Koleksi', Bookmark],
] as const
function remembered(): Account | undefined {
  try {
    const a = JSON.parse(localStorage.getItem('account') ?? 'null') as Account | null
    return a?.permissionId ? a : undefined
  } catch {
    return undefined
  }
}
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
  initial,
  switching,
}: {
  start: () => void
  connect: (s: Source) => void
  expired: boolean
  initial?: Connection
  switching: boolean
}) {
  const [show, set] = useState(switching)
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
          {androidApp ? (
            <AndroidLogin connect={connect} initial={initial} switching={switching} />
          ) : activeDrive ? (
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
function Privacy({ connected = false }: { connected?: boolean }) {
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
      <Header title="Privasi dan data" back>
        {connected && <RefreshButton />}
      </Header>
      <div className="sheet">
        <h2>Arsip pribadi</h2>
        <p>
          {appName} membaca metadata, foto, dan video dari folder RaKeepsake di akun Google Drive kamu. Demo
          memakai contoh fiktif lokal.
        </p>
        <p>
          {androidApp
            ? 'Izin yang diminta adalah membaca semua file Drive, supaya file yang kamu unggah sendiri ikut terbaca. Izin ini tidak bisa mengubah atau menghapus file. Yang ditampilkan dan disimpan di HP hanya isi folder RaKeepsake. Izin terbatas hanya membuka unggahan RaKeepsake.'
            : 'Izin drive.file secara teknis juga mendukung perubahan file. Aplikasi ini hanya membaca arsip.'}
        </p>
        <h2>Di perangkat ini</h2>
        <p>
          Indeks, preferensi, favorit, simpanan, dan riwayat berada di penyimpanan browser sampai kamu
          menghapusnya atau browser membersihkannya. Orang yang memakai profil browser yang sama mungkin bisa
          mengakses data lokal. Token Google hanya ada di memori sesi.
        </p>
        {androidApp && (
          <>
            <h2>Foto profil</h2>
            <p>
              Aplikasi membuka halaman publik akun di arsipmu untuk mengambil foto profilnya, langsung ke
              situs X, TikTok, Instagram, IDN dan YouTube. Nama akun dan alamat IP kamu terlihat oleh situs
              itu. Akun Google dan isi arsip tidak dikirim. Matikan di Pengaturan bila tidak perlu.
            </p>
          </>
        )}
        {androidApp && (
          <>
            <h2>Pembaruan</h2>
            <p>Halaman Pengaturan menanyakan versi terbaru ke GitHub. Data akun tidak dikirim.</p>
          </>
        )}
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
      <Header title="Pengaturan" back>
        <RefreshButton />
      </Header>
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
        {androidApp && isDrive(source) && (
          <>
            <label className="row">
              <input
                type="checkbox"
                checked={prefs.webFaces !== false}
                onChange={(e) => settings({ webFaces: e.target.checked })}
              />
              Foto profil dari media sosial
            </label>
            <small>Diambil dari halaman publik X, TikTok, Instagram dan IDN, tanpa login.</small>
          </>
        )}
        {androidApp && <Update />}
        {!androidDemo && !androidApp && (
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
      <Header title="Sumber" back>
        <RefreshButton />
      </Header>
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
const desktop = matchMedia('(min-width: 1280px)')
/** Panel samping hanya ada di layar lebar, jadi HP tidak ikut menyiapkannya. */
const useWide = () =>
  useSyncExternalStore(
    (change) => {
      desktop.addEventListener('change', change)
      return () => desktop.removeEventListener('change', change)
    },
    () => desktop.matches,
  )
const isFull = (kind: string) => ['video', 'story', 'live', 'lihat'].includes(kind)
type View = { id: string; loc: Location; used: boolean }
/** Channel atau video yang diminta lewat tautan membutuhkan halaman baru. */
const asked = (loc: Location) => !!(loc.state?.channel || loc.state?.id)
let serial = 0
const spare = (path: string): View => {
  const key = 'siap' + ++serial
  return { id: key, used: false, loc: { pathname: path, search: '', hash: '', state: null, key } as Location }
}
/**
 * Halaman menu dipasang sekali dan tetap hidup, seperti di aplikasi biasa. Tiap halaman memegang lokasinya sendiri,
 * jadi pilihan dan posisinya tidak berubah saat alamat berganti. Video selalu baru supaya urutannya teracak lagi.
 */
function useViews() {
  const loc = useLocation(),
    [, redraw] = useReducer((n: number) => n + 1, 0),
    [{ kept, names }] = useState(() => ({ kept: new Map<string, View>(), names: new Map<string, View>() })),
    path = loc.pathname
  let view: View = { id: loc.key, loc, used: true }
  if (tabs.includes(path)) {
    const old = kept.get(path),
      free = old && !asked(loc) && !asked(old.loc) && (path !== '/video' || !old.used)
    view = names.get(loc.key) ?? (free ? old : view)
    view.used = true
    names.set(loc.key, view)
    kept.set(path, view)
  }
  useEffect(
    () =>
      onSummon((to) => {
        if (kept.has(to)) return
        kept.set(to, spare(to))
        redraw()
      }),
    [kept],
  )
  const { source, version, channels } = useSession(),
    ready = channels.length > 0
  useEffect(() => {
    let live = true,
      timer = 0
    // Menu yang belum dibuka disiapkan satu per satu saat senggang.
    const fill = () => {
      if (!live || !slides()) return
      const to = tabs.find((t) => !kept.has(t))
      if (!to) return
      whenStill(() => {
        if (!live || kept.has(to)) return
        kept.set(to, spare(to))
        startTransition(redraw)
        timer = window.setTimeout(() => {
          park()
          fill()
        }, 150)
      })
    }
    whenStill(() => {
      if (!live) return
      const old = kept.get('/video')
      if (old?.used && path !== '/video') {
        kept.delete('/video')
        startTransition(redraw)
      }
      if (tabs.includes(path) && ready) timer = window.setTimeout(fill, 400)
    })
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [path, loc.key, kept, ready, source, version])
  const list = [...kept.values()]
  if (!list.includes(view)) list.push(view)
  return { view, list }
}
/** Berjalan sebelum efek halaman, supaya posisi gulir halaman lama tercatat lebih dulu. */
function Landing({ id, path }: { id: string; path: string }) {
  useLayoutEffect(() => land(id), [id, path])
  return null
}
function Shell() {
  const { source, leave, renew } = useSession(),
    loc = useLocation(),
    nav = useNavigate(),
    path = loc.pathname,
    [, kind] = path.split('/'),
    full = isFull(kind),
    { view, list } = useViews(),
    wide = useWide()
  // Halaman lain disiapkan di latar supaya pindah menu tidak menunggu unduhan kode.
  useEffect(() => {
    void loadBrowse().catch(() => {})
    void loadPlayer().catch(() => {})
  }, [])
  const go = (url: string) => {
    if (path !== url) slideTo(path, url, () => nav(url))
    else if (url === '/video') {
      nav(url)
      void renew()
    } else if (scrollY > 8) {
      window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' })
      void renew()
    } else void renew(url === '/' ? 'feed' : url === '/jelajah' ? 'explore' : undefined)
  }
  return (
    <div className={full ? 'immersive' : 'shell'}>
      {(!full || path === '/video' || kind === 'lihat') && kind !== 'post' && (
        <GlassNav
          path={path}
          items={navs}
          go={go}
          before={
            <Link className="navBrand" to="/">
              <Logo />
            </Link>
          }
          after={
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
          }
        />
      )}
      <Landing id={view.id} path={path} />
      {list.map((v) => (
        <Routes key={v.id} location={v.loc}>
          <Route path="*" element={<Page id={v.id} live={v === view} />} />
        </Routes>
      ))}
      {wide && !full && kind !== 'post' && <Aside />}
    </div>
  )
}
function Aside() {
  const { channels } = useSession()
  return (
    <aside>
      <Continue compact />
      <h2>Kreator terbaru</h2>
      {channels.slice(0, 6).map((c) => (
        <Link key={c.id} className="author" to={'/kreator/' + c.id}>
          <Avatar c={c} />
          <span>
            <b>{c.name}</b>
            <small>
              {c.platform === 'youtube' ? <PlatformLabel platform={c.platform} /> : '@' + c.handle} ·{' '}
              {c.count} arsip
            </small>
          </span>
        </Link>
      ))}
      <Link className="privacyLink" to="/privasi">
        <ShieldCheck size={16} />
        Privasi dan data
      </Link>
    </aside>
  )
}
const Page = memo(function Page({ id: view, live }: { id: string; live: boolean }) {
  const { source, busy, memory, version, renew, mix, order } = useSession()
  const loc = useLocation(),
    nav = useNavigate(),
    back = useBack(),
    path = loc.pathname,
    tab = tabs.includes(path),
    main = useRef<HTMLElement>(null)
  const [, kind, id] = path.split('/')
  const full = isFull(kind)
  const pull = useRef<HTMLDivElement>(null),
    fresh = useRef(renew)
  fresh.current = renew
  // Isi menu lain disiapkan saat senggang.
  useEffect(() => {
    if (!tab || !live) return
    const timer = setTimeout(
      () =>
        warmRows(source, version, [
          [{ mode: 'feed' }, feedStep, { order: 'acak', stamp: mix.feed, lead: mix.lead }],
          [{ mode: 'stories' }, storyLimit],
          [{}, 18, { order, stamp: mix.explore }],
        ]),
      900,
    )
    return () => clearTimeout(timer)
  }, [source, version, tab, live, mix, order])
  useEffect(() => {
    const el = main.current
    if (!el || (full && path !== '/video') || (!tab && !isDrive(source))) return
    let touch: Track | null = null,
      drag: ReturnType<typeof sideDrag> | undefined
    // Tarik dari puncak halaman untuk memeriksa Drive tanpa mengganti menu.
    const where = path === '/' ? 'feed' : path === '/jelajah' ? 'explore' : undefined
    let top = false,
      owned = false
    const tug = (dy: number) => {
      const ring = pull.current
      if (!ring) return
      const d = Math.min(92, dy * 0.45)
      ring.style.transition = dy > 0 ? 'none' : ''
      ring.style.transform = dy > 0 ? `translate(-50%, ${d}px) rotate(${d * 4}deg)` : ''
      ring.style.opacity = dy > 0 ? String(Math.min(1, d / 50)) : ''
    }
    const passive = { passive: true }
    // Video di bawah jari bisa dilepas di tengah geseran. Gerakannya didengar langsung dari elemen itu,
    // karena elemen yang sudah lepas tidak lagi meneruskannya ke halaman.
    let held: EventTarget | null = null
    const drop = () => {
      held?.removeEventListener('touchmove', move as EventListener)
      held?.removeEventListener('touchend', end as EventListener)
      held?.removeEventListener('touchcancel', end as EventListener)
      held = null
    }
    const start = (e: TouchEvent) => {
      drop()
      // Pemutar mengelola tarikan sendiri. Halaman Video yang masih kosong memakai tarikan biasa.
      if ((e.target as Element).closest('.viewer,dialog,input,textarea,select')) return
      held = e.target
      held?.addEventListener('touchmove', move as EventListener, passive)
      held?.addEventListener('touchend', end as EventListener, passive)
      held?.addEventListener('touchcancel', end as EventListener, passive)
      touch = e.touches.length > 1 ? null : new Track(e.touches[0].clientX, e.touches[0].clientY)
      // Album dan baris geser memegang arah samping. Tarikan ke bawah tetap milik halaman.
      owned = !tab || ownsSwipe(e.target, el)
      top = (!!where || isDrive(source)) && scrollY <= 0
    }
    const move = (e: TouchEvent) => {
      if (!touch) return
      // Pratinjau terbuka saat jari masih menahan, jadi gerakannya bukan lagi milik halaman.
      if (document.querySelector('.peek')) {
        touch = null
        return
      }
      touch.move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp)
      if (touch.axis === 'x') {
        if (!owned) (drag ??= sideDrag(path, (to) => nav(to))).move(touch.dx)
      } else if (touch.axis === 'y' && top) tug(scrollY <= 0 ? touch.dy : 0)
    }
    const end = (e: TouchEvent) => {
      if (!e.touches.length) drop()
      if (touch?.axis === 'x') {
        if (owned) return
        touch.release(e.timeStamp)
        drag?.end(touch.dx, e.type === 'touchend' ? touch.speed : 0)
        drag = undefined
      } else if (touch?.axis === 'y' && top) {
        tug(0)
        if (scrollY <= 0 && touch.dy > 150 && e.type === 'touchend') void fresh.current(where)
      }
      touch = null
    }
    el.addEventListener('touchstart', start, passive)
    return () => {
      drop()
      el.removeEventListener('touchstart', start)
    }
  }, [path, tab, nav, full, source])
  useLayoutEffect(() => {
    // Halaman menu tetap terpasang dan posisinya dipulihkan saat ditampilkan lagi.
    if (tab) return
    const key = 'scroll:' + loc.key
    const old = memory.get(key) as { y: number; index: number; anchor?: string; delta?: number } | undefined
    const root = main.current!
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
  }, [loc.key, memory, tab])
  useEffect(() => {
    if (!live) return
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && path !== '/' && !document.querySelector('dialog[open]')) back()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [back, path, live])
  // Isi halaman tidak ikut digambar ulang saat halamannya hanya ditampilkan atau disembunyikan.
  const content = useMemo(() => {
    if (full) return <Player kind={kind} id={id} />
    switch (path) {
      case '/':
        return <Feed />
      case '/jelajah':
        return <Explore />
      case '/koleksi':
        return <Library />
      case '/pengaturan':
        return <Preferences />
      case '/pengaturan/sumber':
        return <SourcePage />
      default:
        return kind === 'kreator' ? <Profile id={id} /> : kind === 'post' ? <Detail id={id} /> : <Empty />
    }
  }, [full, kind, id, path])
  return (
    <main
      ref={main}
      tabIndex={-1}
      className={'main' + (tab ? ' swipes' : '') + (full ? ' full' : '')}
      data-page={view}
      data-path={path}
      data-at="off"
    >
      <div ref={pull} className="pull" aria-hidden="true">
        <RefreshCw size={20} />
      </div>
      {busy && (
        <div className="status" role="status">
          {busy}
        </div>
      )}
      <Live value={live}>
        <Suspense fallback={null}>{content}</Suspense>
      </Live>
    </main>
  )
})
export default function App() {
  const loc = useLocation(),
    nav = useNavigate()
  const [source, setSource] = useState<Source>(),
    [message, setMessage] = useState(''),
    [online, setOnline] = useState(navigator.onLine)
  const [restoring, restore] = useState(androidApp || sessionStorage.getItem('mode') === 'demo')
  const [initial, setInitial] = useState<Connection>(),
    [switching, setSwitching] = useState(false)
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
    (erase: boolean, reason?: 'expired' | 'switch') => {
      epoch.current++
      if (androidApp && source && isDrive(source) && (erase || reason === 'switch')) void forgetAndroid()
      if (androidApp && source && isDrive(source)) localStorage.removeItem('account')
      setInitial(undefined)
      setSwitching(reason === 'switch')
      if (reason === 'expired') sessionStorage.setItem('mode', 'locked')
      else sessionStorage.removeItem('mode')
      if (source) void source.close(erase).catch(() => notify('Tutup tab lain lalu coba hapus data lagi.'))
      setSource(undefined)
      document.documentElement.dataset.theme = 'Sistem'
      setMessage('')
      nav('/mulai', { replace: true })
    },
    [source, nav, notify],
  )
  const connect = (s: Source) => {
    sessionStorage.setItem('mode', 'locked')
    if (androidApp)
      localStorage.setItem(
        'account',
        JSON.stringify({ permissionId: s.scope.accountKey.replace('google:', ''), emailAddress: s.name }),
      )
    setSwitching(false)
    setSource(s)
    if (location.pathname === '/mulai') nav('/', { replace: true })
  }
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
  // Aplikasi Android menyambung sendiri ke akun terakhir saat dibuka.
  const auto = useRef(async () => {
    const now = epoch.current
    const cached = remembered()
    if (cached) {
      try {
        // Arsip terakhir tampil dulu, akun diverifikasi di latar.
        connect(await drive(null, undefined, undefined, cached))
        restore(false)
        return
      } catch {
        localStorage.removeItem('account')
      }
    }
    try {
      const result = await connectAndroid('silent')
      if (result.status === 'ok') {
        const next = await drive(null)
        next.wide = result.wide
        if (now === epoch.current) {
          connect(next)
          return
        }
        await next.close(false)
      } else setInitial(result)
    } catch {
      setInitial({ status: 'network' })
    } finally {
      restore(false)
    }
  })
  useEffect(() => {
    document.title = appName
    if (sessionStorage.getItem('mode') === 'demo') void first.current(true)
    else if (androidApp) void auto.current()
  }, [])
  useEffect(() => {
    const status = () => setOnline(navigator.onLine),
      blocked = () => notify('Tutup tab lain agar penyimpanan dapat diperbarui.')
    const expire = () => {
      if (source && isDrive(source)) leave(false, 'expired')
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
  return (
    <Suspense fallback={<div className="empty">Memuat…</div>}>
      {!online && !androidDemo && (
        <div className="status">
          Kamu sedang offline. <button onClick={() => location.reload()}>Coba lagi</button>
        </div>
      )}
      {loc.pathname === '/privasi' && !source ? (
        <Privacy />
      ) : restoring ? (
        androidApp ? (
          <div className="empty">Menyambungkan ke Drive…</div>
        ) : null
      ) : source ? (
        <Session source={source} leave={leave} notify={notify}>
          {loc.pathname === '/privasi' ? (
            <Privacy connected />
          ) : loc.pathname === '/mulai' ? (
            <Navigate replace to="/" />
          ) : (
            <Shell />
          )}
        </Session>
      ) : loc.pathname !== '/mulai' ? (
        <Navigate replace to="/mulai" />
      ) : (
        <Welcome
          start={() => start()}
          connect={connect}
          expired={!switching && sessionStorage.getItem('mode') === 'locked'}
          initial={initial}
          switching={switching}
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
      <LaunchSplash hold={restoring} />
    </Suspense>
  )
}
