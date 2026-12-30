// Jembatan ke aplikasi Android. Token Google tetap di sisi native dan tidak pernah masuk ke halaman ini.
export const androidApp = import.meta.env.MODE === 'android'
export type Connection = {
  status: 'ok' | 'consent' | 'cancelled' | 'unregistered' | 'network' | 'error'
  sha1?: string
  code?: number
  /** Izin mencakup semua file Drive (hanya baca), bukan hanya unggahan RaKeepsake. */
  wide?: boolean
}
/** silent: tanpa dialog. ask: tampilkan izin bila perlu. switch: pilih akun lain. widen: tambah izin baca semua file. file: izin terbatas. */
export async function connectAndroid(
  mode: 'silent' | 'ask' | 'switch' | 'widen' | 'file',
  signal?: AbortSignal,
): Promise<Connection> {
  const response = await fetch('/auth/connect?mode=' + mode, { cache: 'no-store', signal })
  if (!response.ok) return { status: 'error', code: response.status }
  return (await response.json()) as Connection
}
export async function forgetAndroid() {
  await fetch('/auth/forget', { cache: 'no-store' }).catch(() => {})
}
export function connectionMessage(c: Connection) {
  switch (c.status) {
    case 'cancelled':
      return 'Google belum memberi izin. Kalau kamu tidak membatalkannya, pastikan APK ini sudah terdaftar di Google Cloud dengan data berikut.'
    case 'network':
      return 'Google tidak terjangkau. Periksa internet lalu coba lagi.'
    case 'unregistered':
      return 'APK ini belum terdaftar di Google Cloud. Tambahkan OAuth client Android dengan data berikut.'
    default:
      return 'Akun Google belum bisa disambungkan' + (c.code ? ' (kode ' + c.code + ').' : '.')
  }
}
