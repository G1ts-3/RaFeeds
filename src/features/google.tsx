import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router'
import { drive, permission, type Drive } from '../data/drive'
import { validId } from '../domain/importer'
import { connectAndroid, connectionMessage, type Connection } from '../data/android'
import { useSession } from '../app/session'
type Token = { access_token?: string; scope?: string; expires_in: number; error?: string }
type Pick = { action: string; docs?: { id: string }[] }
interface Builder {
  addView: (v: unknown) => Builder
  setAppId: (v: string) => Builder
  setDeveloperKey: (v: string) => Builder
  setOAuthToken: (v: string) => Builder
  setCallback: (cb: (r: Pick) => void) => Builder
  build: () => { setVisible: (b: boolean) => void }
}
interface PickerView {
  setIncludeFolders: (v: boolean) => PickerView
  setSelectFolderEnabled: (v: boolean) => PickerView
}
declare const google: {
  accounts: {
    oauth2: {
      initTokenClient: (options: {
        client_id: string
        scope: string
        include_granted_scopes: boolean
        callback: (t: Token) => void
        error_callback: () => void
      }) => { requestAccessToken: () => void }
    }
  }
  picker: { PickerBuilder: new () => Builder; DocsView: new () => PickerView }
}
declare const gapi: { load: (name: string, options: { callback: () => void; onerror: () => void }) => void }
const env = import.meta.env
const canPick =
  env.VITE_ENABLE_PICKER === 'true' && !!env.VITE_GOOGLE_PROJECT_NUMBER && !!env.VITE_GOOGLE_PICKER_API_KEY
const scripts = new Map<string, Promise<void>>()
function load(url: string) {
  if (!scripts.has(url))
    scripts.set(
      url,
      new Promise<void>((resolve, reject) => {
        const s = document.createElement('script')
        s.src = url
        s.async = true
        s.onload = () => resolve()
        s.onerror = () => {
          scripts.delete(url)
          reject(Error('Google tidak dapat dihubungi.'))
        }
        document.head.appendChild(s)
      }),
    )
  return scripts.get(url)!
}
async function pick(token: string) {
  if (!canPick) return []
  await load('https://apis.google.com/js/api.js')
  await new Promise<void>((resolve, reject) => gapi.load('picker', { callback: resolve, onerror: reject }))
  return new Promise<string[]>((resolve) => {
    const view = new google.picker.DocsView().setIncludeFolders(true).setSelectFolderEnabled(true)
    new google.picker.PickerBuilder()
      .addView(view)
      .setAppId(env.VITE_GOOGLE_PROJECT_NUMBER)
      .setDeveloperKey(env.VITE_GOOGLE_PICKER_API_KEY)
      .setOAuthToken(token)
      .setCallback((r) => {
        if (r.action === 'picked') resolve((r.docs ?? []).map((f) => f.id).filter((id) => validId.test(id)))
        if (r.action === 'cancel') resolve([])
      })
      .build()
      .setVisible(true)
  })
}
export function GoogleLogin({ connect }: { connect: (s: Drive) => void }) {
  const [ready, set] = useState(false),
    [finding, setFinding] = useState(false),
    [error, fail] = useState(''),
    alive = useRef(true)
  useEffect(() => {
    alive.current = true
    load('https://accounts.google.com/gsi/client')
      .then(() => set(true))
      .catch(() => fail('Google belum dapat dihubungi. Periksa sambungan.'))
    return () => {
      alive.current = false
    }
  }, [])
  function login() {
    set(false)
    fail('')
    const cancel = () => {
      setFinding(false)
      fail('Izin belum diberikan. Jika pop-up diblokir, buka aplikasi di browser lalu coba lagi.')
      set(true)
    }
    try {
      google.accounts.oauth2
        .initTokenClient({
          client_id: env.VITE_GOOGLE_CLIENT_ID,
          scope: permission,
          include_granted_scopes: false,
          error_callback: cancel,
          callback: async (t) => {
            if (!alive.current) return
            if (
              t.error ||
              !t.access_token ||
              !t.scope?.split(' ').includes(permission) ||
              !(Number(t.expires_in) > 15)
            ) {
              cancel()
              return
            }
            try {
              setFinding(true)
              const source = await drive(t.access_token, Number(t.expires_in), pick)
              if (alive.current) connect(source)
              else await source.close(false)
            } catch {
              setFinding(false)
              fail('Akun tidak bisa diverifikasi. Periksa izin dan koneksi.')
              set(true)
            }
          },
        })
        .requestAccessToken()
    } catch {
      cancel()
    }
  }
  return (
    <>
      <p>
        Pilih akun Google yang dipakai RaKeepsake. Isi folder RaKeepsake langsung muncul di Beranda. Aplikasi
        hanya membaca arsip, dan token hanya berlaku selama sesi.
      </p>
      {error && <p role="alert">{error}</p>}
      <button disabled={!ready || finding} className="primary" onClick={login}>
        {finding ? 'Menyambungkan…' : ready ? 'Lanjutkan dengan Google' : 'Menunggu Google…'}
      </button>
    </>
  )
}
export function Sources() {
  const { source, sync, busy, status, channels, notify, refresh, leave } = useSession(),
    s = source as Drive
  const nav = useNavigate()
  const count = channels.reduce((n, c) => n + c.count, 0)
  async function choose() {
    try {
      const ids = await s.pick()
      if (!ids.length || s.signal.aborted) return
      await s.select(ids)
      await refresh()
      await sync(true, true)
      if (!s.signal.aborted && (await s.db.count('posts'))) nav('/', { replace: true })
    } catch {
      notify('Pemilihan file gagal. Periksa konfigurasi Picker.')
    }
  }
  return (
    <div className="sheet">
      <h2>{s.name}</h2>
      {s.roots.length ? (
        <p>
          Folder RaKeepsake di akun ini dibaca otomatis. {count} postingan dari {channels.length} kanal.
        </p>
      ) : (
        !busy && (
          <p>
            Folder RaKeepsake belum terlihat di akun ini. Pastikan akunnya sama dengan yang dipakai RaKeepsake
            dan sudah ada unggahan, lalu sinkronkan lagi.
          </p>
        )
      )}
      <button className="primary" disabled={!!busy} onClick={() => sync()}>
        Sinkronkan
      </button>
      {s.roots.length > 0 && (
        <button className="action" disabled={!!busy} onClick={() => sync(true, true)}>
          Bangun ulang indeks lokal
        </button>
      )}
      {canPick && !s.roots.length && (
        <button className="action" disabled={!!busy} onClick={choose}>
          Pilih dari Drive
        </button>
      )}
      <button className="action" disabled={!!busy} onClick={() => leave(false, 'switch')}>
        Ganti akun Google
      </button>
      {status?.limited && <p>Beberapa file belum bisa dibaca. Coba bangun ulang indeks lokal.</p>}
      <p>
        File yang kamu unggah sendiri lewat aplikasi atau situs Drive belum bisa dibaca. Google hanya membuka
        file yang diunggah lewat RaKeepsake untuk RaFeeds.
      </p>
      {s.review.length > 0 && (
        <details>
          <summary>Tinjau file ({s.review.length})</summary>
          <p>
            Salinan dengan ukuran yang sama, atau metadata yang belum lengkap. File ini tidak muncul di arsip.
          </p>
          {s.review.map((name, i) => (
            <p key={i}>{name}</p>
          ))}
        </details>
      )}
    </div>
  )
}
export function AndroidLogin({
  connect,
  initial,
  switching,
}: {
  connect: (s: Drive) => void
  initial?: Connection
  switching: boolean
}) {
  const [busy, wait] = useState(false),
    [result, set] = useState(initial)
  async function login() {
    wait(true)
    set(undefined)
    try {
      const c = await connectAndroid(switching ? 'switch' : 'ask')
      if (c.status === 'ok') {
        connect(await drive(null))
        return
      }
      set(c)
    } catch {
      set({ status: 'network' })
    }
    wait(false)
  }
  return (
    <>
      <p>
        Pilih akun Google yang dipakai RaKeepsake. Isi folder RaKeepsake langsung muncul di Beranda. Aplikasi
        hanya membaca arsip.
      </p>
      {result && result.status !== 'consent' && <p role="alert">{connectionMessage(result)}</p>}
      {result?.sha1 && (
        <p style={{ overflowWrap: 'anywhere', userSelect: 'text' }}>
          Package: id.rafeeds
          <br />
          SHA-1: {result.sha1}
        </p>
      )}
      <button disabled={busy} className="primary" onClick={login}>
        {busy ? 'Menyambungkan…' : 'Lanjutkan dengan Google'}
      </button>
    </>
  )
}
