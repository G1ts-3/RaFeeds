import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router'
import { drive, permission, type Drive } from '../data/drive'
import { folder, validId, media, isSidecar, type FileRow } from '../domain/importer'
import { useSession } from '../app/session'
import { Dialog } from '../ui/common'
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
              if (!source.roots.length) {
                try {
                  const found = await source.discover()
                  if (found.length) await source.select(found)
                } catch {
                  // Fall back cleanly to manual source selection if discovery fails.
                }
              }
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
        Berikan akses ke folder RaKeepsake atau file pilihan. Aplikasi hanya membaca arsip, dan token hanya
        berlaku selama sesi.
      </p>
      {error && <p role="alert">{error}</p>}
      <button disabled={!ready || finding} className="primary" onClick={login}>
        {finding ? 'Menyiapkan folder RaKeepsake…' : ready ? 'Lanjutkan dengan Google' : 'Menunggu Google…'}
      </button>
    </>
  )
}
export function Sources() {
  const { source, sync, busy, status, notify, refresh } = useSession(),
    s = source as Drive
  const [options, list] = useState<FileRow[]>([]),
    [chosen, select] = useState(s.roots),
    [cursor, more] = useState<string>(),
    [error, fail] = useState(''),
    [confirm, set] = useState(false),
    [loading, wait] = useState(false)
  const nav = useNavigate()
  async function loadMore(page?: string) {
    wait(true)
    fail('')
    try {
      const result = await s.api.list(undefined, page)
      if (s.signal.aborted) return
      list((items) => [
        ...new Map(
          [...items, ...result.files]
            .filter(
              (f) =>
                !f.driveId &&
                !f.trashed &&
                (media.test(f.mimeType) || f.mimeType === folder || isSidecar(f.name)),
            )
            .map((f) => [f.id, f]),
        ).values(),
      ])
      more(result.nextPageToken)
      if (result.incompleteSearch) fail('Daftar belum lengkap.')
    } catch {
      fail('Daftar belum bisa dibaca. Coba lagi atau periksa akses Google.')
    } finally {
      wait(false)
    }
  }
  const resume = useRef(sync)
  useEffect(() => {
    if (s.roots.length) void resume.current(false)
  }, [s])
  const initial = useRef(loadMore)
  useEffect(() => {
    void initial.current()
  }, [])
  async function choose() {
    try {
      const ids = await s.pick()
      const files = await Promise.all(ids.map((id) => s.api.file(id)))
      if (s.signal.aborted) return
      list((prev) => [...new Map([...prev, ...files].map((f) => [f.id, f])).values()])
      select((prev) => [...new Set([...prev, ...ids])])
    } catch {
      notify('Pemilihan file gagal. Periksa konfigurasi Picker.')
    }
  }
  async function apply() {
    set(false)
    await s.select(chosen)
    await refresh()
    await sync(true, true)
    if (!s.signal.aborted && (await s.db.count('posts'))) nav('/', { replace: true })
  }
  return (
    <div className="sheet">
      <h2>{s.name}</h2>
      <p>Hanya file pilihan dan isi folder yang dapat diakses. Akses ke unggahan baru belum terverifikasi.</p>
      {canPick && (
        <button className="action" onClick={choose}>
          Pilih dari Drive
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {!options.length && !loading && (
        <p>
          Folder RaKeepsake belum terlihat otomatis dengan izin drive.file. Pastikan proyek Google Cloud sama
          dengan RaKeepsake atau pilih folder lewat Google Picker.
        </p>
      )}
      {options.map((f) => (
        <label className="flex gap-3 items-center min-h-11" key={f.id}>
          <input
            type="checkbox"
            checked={chosen.includes(f.id)}
            onChange={() =>
              select(chosen.includes(f.id) ? chosen.filter((id) => id !== f.id) : [...chosen, f.id])
            }
          />
          <span>
            {f.name}
            <small>{f.mimeType === folder ? 'Folder' : 'File'}</small>
          </span>
        </label>
      ))}
      {(cursor || error) && (
        <button className="link" disabled={loading} onClick={() => loadMore(cursor)}>
          {error ? 'Coba lagi' : 'Muat lagi'}
        </button>
      )}
      {loading && <p>Memuat daftar…</p>}
      {chosen.length > 0 && (
        <button className="link" disabled={!!busy} onClick={() => select([])}>
          Kosongkan pilihan
        </button>
      )}
      <button
        className="primary"
        disabled={!!busy || (!chosen.length && !s.roots.length)}
        onClick={() => set(true)}
      >
        Terapkan pilihan ({chosen.length})
      </button>
      <button className="action" disabled={!!busy || !s.roots.length} onClick={() => sync()}>
        Sinkronkan
      </button>
      {s.roots.length > 0 && (
        <button className="action" disabled={!!busy} onClick={() => sync(true, true)}>
          Bangun ulang indeks lokal
        </button>
      )}
      {status?.limited && <p>Beberapa file belum bisa dibaca. Tinjau akses Google dan pilihan sumber.</p>}
      {s.review.length > 0 && (
        <details>
          <summary>Tinjau file ({s.review.length})</summary>
          <p>Nama atau metadata belum cukup untuk menentukan kanal. File ini tidak muncul di arsip.</p>
          {s.review.map((name, i) => (
            <p key={i}>{name}</p>
          ))}
        </details>
      )}
      {confirm && (
        <Dialog title="Konfirmasi sumber" close={() => set(false)}>
          <p>
            {chosen.length
              ? 'Saya memastikan semua pilihan dan isi subfolder merupakan arsip Kreator. Jangan sertakan folder campuran atau Ruang Oshi.'
              : 'Lepaskan semua sumber dari tampilan lokal?'}
          </p>
          <p>File di Drive tetap utuh.</p>
          <button className="primary" onClick={apply}>
            Konfirmasi
          </button>
          <button className="action" onClick={() => set(false)}>
            Batal
          </button>
        </Dialog>
      )}
    </div>
  )
}
