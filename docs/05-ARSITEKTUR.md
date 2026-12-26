# 05 · Arsitektur aplikasi

## Pilihan awal

Gunakan SPA statis dengan React, TypeScript strict dan Vite. Hosting awal Cloudflare Pages atau host HTTPS setara. APK bekerja sendiri. Tidak ada database server wajib untuk versi pertama. Login Google di browser memberi akses Drive sementara. Jika pemutaran privat memerlukan server pendamping, lihat gerbang keputusan di [dokumen media](10-MEDIA.md).

```mermaid
flowchart TD
    APK["RaKeepsake"] -->|Unggah| G["Google Drive"]
    G -->|Metadata| D["Adapter Drive"]
    D --> I["Pengindeks lokal"]
    F["Fixture demo"] --> I
    I --> DB["IndexedDB terpisah"]
    DB --> R["Kueri feed dan profil"]
    R --> U["React UI"]
    U -->|Pilih media| M["Pengendali pemutar"]
    M -->|Baca sesuai izin| G
    M -->|Mode demo| L["Aset lokal"]
```

## Dependensi

| Peran | Pilihan | Batas |
|---|---|---|
| UI | React dan React DOM, TypeScript | Hindari SSR, hidrasi dan set komponen besar untuk MVP. |
| Bundling | Vite dan plugin React resmi | Hasil statis di `dist`. Kunci versi kompatibel setelah build berhasil. |
| Tampilan | Tailwind CSS melalui plugin Vite dan variabel CSS | Gunakan CSS biasa untuk safe area dan scroll snap. Impor hanya ikon Lucide yang digunakan. |
| Rute | React Router dalam mode library | Lazy-load rute nonawal. Dukung deep link dan riwayat. |
| State UI | State React, Zustand kecil untuk antrean dan preferensi bila dibutuhkan | Jangan salin seluruh basis data ke store. Sesi tidak dipersist. |
| Data lokal | IndexedDB melalui satu wrapper seperti `idb` | Transaksi untuk indeks dan cursor. Hindari daftar JSON besar di localStorage. |
| Akses Drive | Google Identity Services dan Fetch API, Google Picker bila diaktifkan | Muat SDK saat masuk ke alur Drive. Tidak perlu SDK Drive besar untuk membaca REST. |
| Pemutar | Elemen video dan audio bawaan, IntersectionObserver, AbortController | Satu pengendali playback per tab. |
| PWA | `vite-plugin-pwa`, mode `injectManifest` bila ada logika worker khusus | Satu service worker untuk satu scope. |
| Tes | Vitest, Testing Library, fake-indexeddb dan Playwright | Dependensi pengujian tetap di devDependencies. |

## Batas direktori yang disarankan

| Lokasi | Tanggung jawab |
|---|---|
| `src/app` | Router, provider, error boundary, konfigurasi nama, mode dan tema |
| `src/features/{feed,explore,profile,stories,player,library,settings}` | Layar dan interaksi per fitur |
| `src/ui` | Avatar, tombol, media frame, menu, sheet, empty state dan pola aksesibilitas |
| `src/domain` | Tipe, parser, normalisasi, grouping dan perizinan sumber. Tidak mengimpor React. |
| `src/data/{drive,demo,db}` | Klien Drive, fixture lokal, repositori, indeks dan migrasi |
| `src/sync` | Pemindaian, perubahan, backoff, scheduler dan pembatalan |
| `src/media` | Resolusi sumber, Range, lifecycle, progressive loading dan pembersihan |
| `src/pwa` | Instalasi, pembaruan, cache shell dan worker |
| `tests/{unit,integration,e2e,fixtures}` | Uji deterministik, stub jaringan, generator data dan aset lokal |
| `public` | Aset publik, ikon, berkas hosting. Jangan menaruh data pengguna di sini. |

## Kontrak inti

```ts
type Scope = {
  accountKey: string
  space: 'creator' | 'oshi'
  sourceKey: string
  epoch: number
}

type Page<T> = { items: T[], next?: string, incomplete?: boolean }
type MediaLease = {
  src: string
  dispose(): void
}

interface ArchiveSource<FileRow, ChangePage> {
  start(scope: Scope, signal: AbortSignal): Promise<string>
  list(scope: Scope, parent: string, page: string | undefined, signal: AbortSignal): Promise<Page<FileRow>>
  changes(scope: Scope, cursor: string, signal: AbortSignal): Promise<ChangePage>
  open(scope: Scope, fileKey: string, signal: AbortSignal): Promise<MediaLease>
}
```

Gunakan implementasi demo dan Drive dengan kontrak sama. Pemutar hanya menerima sumber yang telah diperiksa. `epoch` bertambah saat keluar atau mengganti konteks dan tidak menjadi bagian dari kunci persisten. Tolak hasil async yang konteksnya kadaluwarsa.

## Alur eksekusi

1. Muat shell, tema, rute dan halaman netral. Jangan memanggil Google dalam demo.
2. Saat identitas terverifikasi, buka namespace yang benar dan baca halaman pertama data tersimpan. Jalankan sinkronisasi saat aktif. Pembaruan tidak mengatur ulang scroll.
3. Gunakan pagination berbasis kunci, pembatalan permintaan, memoization terukur dan worker terpisah jika parsing mulai memblokir UI.
4. Lakukan penulisan lokal optimistis untuk favorit dan progres. Pulihkan state jika transaksi gagal. Aksi ini tidak bergantung pada akses tulis Drive.
5. Tangani error per kartu, rute dan aplikasi secara terpisah. Satu konten rusak tidak boleh menjatuhkan seluruh timeline. Hindari efek ganda dalam React Strict Mode.
