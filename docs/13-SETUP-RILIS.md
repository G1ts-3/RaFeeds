# 13 · Setup lokal dan rilis

Dokumen ini ditujukan untuk agen yang mengimplementasikan proyek. Paket Markdown awal belum berisi `package.json`. Jalankan perintah aplikasi setelah scaffold dan skripnya dibuat.

## 1. Pemeriksaan awal

Jalankan di terminal VS Code dari root viewer. Gunakan versi LTS Node yang memenuhi engine Vite dan plugin yang dipilih, misalnya Node 22.12+ yang masih didukung dependensi atau LTS lebih baru yang kompatibel. Periksa syarat paket saat instalasi. Catat versi aktual di README dan lockfile.

```sh
node --version
npm --version
```

Cek perubahan lokal dengan `git status --short` bila ini repo Git. Gunakan package manager sesuai lockfile. Perintah di bawah mengasumsikan npm dan shell yang mendukung perintah per baris, termasuk PowerShell.

Jika belum ada aplikasi, buat template **di direktori sementara baru yang belum ada**. Ganti nama bila bertabrakan. Jangan meminta generator membersihkan folder berisi spesifikasi.

```sh
npm create vite@latest rafeeds-scaffold -- --template react-ts
```

Periksa hasil, lalu pindahkan hanya berkas sumber dan konfigurasi yang dibutuhkan ke root viewer. Pertahankan README, AGENTS, STATUS, docs, folder .github dan .gitignore yang sudah ada. Gabungkan aturan ignore secara aman. Jangan menyertakan node_modules atau direktori Git dari template. Bersihkan hanya direktori sementara buatan agen setelah memastikan isinya sudah aman. Bila proyek React sudah tersedia, sesuaikan proyek itu tanpa scaffold ulang.

## 2. Dependensi dan skrip

Contoh untuk instalasi baru di root viewer setelah tersedia package.json. Pastikan kompatibilitas peer dependency. Jangan menggunakan force untuk menutupi konflik. Tambahkan library virtualisasi atau validasi hanya jika dipakai. Apabila memakai metode validasi lain, pertahankan semua aturan schema.

```sh
npm install
npm install react-router lucide-react idb zustand
npm install -D tailwindcss @tailwindcss/vite vite-plugin-pwa vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom fake-indexeddb @playwright/test
```

Gunakan plugin Vite resmi untuk Tailwind versi yang sesuai. Pastikan TypeScript aplikasi, worker dan test memiliki konfigurasi lib yang tepat. Jika worker mengimpor Workbox langsung, deklarasikan dependensi terkait secara eksplisit. Tambahkan script berikut di `package.json` dengan penyesuaian pada repo lama.

```json
{
  "scripts": {
    "dev": "vite",
    "typecheck": "tsc -b --pretty false",
    "lint": "eslint .",
    "test": "vitest run",
    "build": "npm run typecheck && vite build",
    "preview": "vite preview",
    "test:e2e": "playwright test"
  }
}
```

Pakai tsconfig yang cocok untuk build mode. Pisahkan pola Vitest dari folder E2E. Atur Playwright webServer ke preview production dengan port tetap dan strictPort. Pastikan tidak berbenturan dengan preview yang sudah hidup. Jangan menonaktifkan rule TypeScript sekadar untuk lolos build.

## 3. Konfigurasi publik

Buat `.env.example` tanpa nilai nyata. Tambahkan `.env.local` dan file env lokal lain ke gitignore. Semua variabel `VITE_*` dapat terlihat pengguna browser.

```dotenv
VITE_APP_NAME=RaFeeds
VITE_GOOGLE_CLIENT_ID=
VITE_GOOGLE_PROJECT_NUMBER=
VITE_GOOGLE_PICKER_API_KEY=
VITE_ENABLE_DRIVE=false
VITE_ENABLE_PICKER=false
```

- Demo aktif tanpa konfigurasi. Ketika Drive dimatikan, sediakan penjelasan setup dan tombol demo tanpa login palsu. Aktifkan Drive setelah client ID ada. Jika Picker dimatikan, antarmuka hanya menawarkan sumber yang sudah dapat diakses.
- Browser key Picker harus dibatasi ke API dan origin yang tepat. Jangan menyimpan service account, OAuth client secret, token, cookie atau data pengguna dalam file frontend.
- Pastikan kode membaca boolean environment secara eksplisit. String `"false"` tidak boleh dianggap aktif. Restart dev server setelah perubahan. Build ulang saat mengubah environment produksi.

## 4. Menyambungkan Google

1. Pemilik memilih proyek Google Cloud sesuai [gerbang akses](07-DRIVE.md). Catat pilihan tanpa mempublikasikan ID pribadi. Aktifkan Google Drive API dan Google Picker API bila diperlukan.
2. Konfigurasi branding, audience, pengguna uji dan scope minimum. Buat OAuth Client ID tipe Web application. Jangan menggunakan client ID Android untuk browser.
3. Daftarkan Authorized JavaScript origins yang persis sesuai skema, host dan port. Untuk pengembangan lokal gunakan `http://localhost`, `http://localhost:5173` dan `http://localhost:4173` sesuai pemakaian. Tambahkan origin HTTPS staging dan produksi yang benar saat sudah dimiliki. Hindari wildcard domain preview.
4. Jika memakai Picker, isi nomor proyek dan browser key terbatas. Set izin ke `drive.file` untuk pengujian awal. Uji pop-up ditutup, izin ditolak dan salah akun. Pengguna melakukan login sendiri di UI.
5. Sebelum distribusi, periksa persyaratan verifikasi Google untuk audience dan scope aktual. Periksa kebijakan privasi, domain dan pembatasan akun. Jangan mengklaim persetujuan Google tanpa bukti.

## 5. Uji lokal dan produksi

Setelah lockfile valid, uji reproducibility dari instalasi bersih yang aman. Di workspace dengan perubahan penting, gunakan salinan kerja terpisah untuk `npm ci`.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

Untuk mencoba manual, jalankan salah satu server berikut di terminalnya sendiri. Setelah build production, periksa manifest, SW, upgrade, deep link, mode offline dan cache pada preview. Dev server saja belum cukup.

```sh
npm run dev -- --port 5173 --strictPort
npm run preview -- --port 4173 --strictPort
```

Untuk HP fisik gunakan origin HTTPS staging yang sesuai dan diizinkan. Localhost laptop tidak sama dengan localhost HP. Jangan membuka akses publik ke folder kerja atau menyimpan token di layanan tunnel.

## 6. Hosting yang disarankan

- Cloudflare Pages statis, root di folder aplikasi, build `npm run build`, output `dist`. Pastikan versi Node sesuai. Deploy hanya ketika pemilik menginginkannya dan akun tujuan jelas.
- Periksa deep link via reload langsung. Pada Pages statis tanpa `404.html` di root, periksa fallback SPA bawaan sebelum menambah aturan. Hindari fallback HTML untuk rute media atau API. Verifikasi Content-Type terlebih dahulu dan gagalkan dengan aman jika rute khusus tidak tersedia.
- Set `public/_headers` untuk host statis sesuai kebutuhan. Uji `Cross-Origin-Opener-Policy: same-origin-allow-popups` untuk OAuth popup, `X-Content-Type-Options: nosniff` dan kebijakan referrer yang kompatibel dengan pembatasan browser key. CSP dibuat sesuai integrasi nyata. Jangan cache HTML dan worker selamanya.
- Hosting public shell tidak membuat file Drive otomatis publik. Jangan menaruh aset pribadi di bundle. Jika ingin situs itu sendiri hanya bisa diakses pemilik, tambahkan kontrol akses hosting setelah menguji kompatibilitas dengan OAuth, manifest dan pekerja layanan.
- Catat build ID dan deployment baik sebelumnya. Untuk rollback, pulihkan build yang diketahui baik, pastikan kompatibilitas migrasi DB dan SW, lalu uji buka ulang tanpa menghapus preferensi. Hentikan rollout saat ada kebocoran antar akun.
