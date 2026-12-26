# Panduan pengembangan RaFeeds

RaKeepsake mengarsipkan media ke Google Drive. RaFeeds menyajikannya sebagai feed pribadi yang bisa dibuka di browser atau dipasang di layar utama. Satu basis kode React melayani Android, iPhone dan desktop.

Demo lokal berjalan tanpa akun Google dan berisi delapan postingan. Nama, ikon dan warna identitas berada di `src/app/brand.json`. Integrasi Drive di web perlu konfigurasi sendiri. Lihat [hasil dan batas pengujian](../STATUS.md).

## Mulai dalam tiga langkah

1. Buka folder proyek yang berisi `package.json` di VS Code. Gunakan Node.js yang mendukung Vite 7. Versi yang diuji adalah Node 26.13.1 dan npm 11.20.0 di Windows.
2. Pada salinan baru jalankan `npm.cmd ci`. Untuk proyek yang sudah terpasang, langsung jalankan `npm.cmd run dev -- --port 5173 --strictPort`. Buka [aplikasi lokal](http://localhost:5173/). Di luar PowerShell, perintah `npm` bisa dipakai sebagai pengganti `npm.cmd`.
3. Pilih **Coba demo**. Geser album Nara, buka profilnya, lalu hubungkan kanal TikTok `@nara.clip`. Pilih **Video** untuk menonton klip. Dari Beranda buka **Sore di studio**, putar sampai detik ke-12, kembali, lalu pilih **Koleksi** untuk melanjutkan.

Mode demo tersimpan selama sesi tab. Favorit, simpanan, pasangan kanal, pengaturan, posisi album dan riwayat disimpan di IndexedDB. **Keluar demo** mempertahankan data. **Hapus data demo** di Pengaturan membersihkannya. Data browser untuk port 5173 dan 4173 terpisah.

## Build dan pengujian

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run preview -- --port 4173 --strictPort
```

Biarkan preview aktif lalu buka [preview produksi](http://localhost:4173/). Pengujian berikut dijalankan dari terminal kedua. Pengujian E2E memakai Chromium, Google Chrome yang terpasang dan WebKit. Skrip pengujian beban membuka server khusus pada port 5197 di mesin sendiri.

```powershell
npx.cmd playwright install chromium webkit
npm.cmd run test:e2e
npm.cmd run test:load
npm.cmd run test:perf
```

Build statis di `dist/` memerlukan server HTTP dengan fallback SPA. Service worker tersedia pada build produksi. Gunakan localhost untuk uji komputer atau origin HTTPS yang telah diizinkan untuk uji HP. Lihat [panduan rilis dan pemulihan](13-SETUP-RILIS.md) sebelum memasang di server. Simpan build sebelumnya agar bisa dikembalikan jika ada regresi. Pertahankan versi skema IndexedDB yang kompatibel saat rollback.

## Aplikasi Android

`npm.cmd run build:app` menghasilkan `RaFeeds.apk` (`id.rafeeds`). Tambahkan `-- --debug` untuk versi yang bisa diinspeksi. Aplikasi memakai akun Google di HP, mencari folder `RaKeepsake` sendiri dan tersambung lagi otomatis saat dibuka.

Sekali saja, di proyek Google Cloud yang sama dengan RaKeepsake: **APIs & Services → Credentials → Create credentials → OAuth client ID → Android**, isi package `id.rafeeds` dan SHA-1 `39:97:0D:BC:1D:1A:95:09:9A:6D:34:91:1F:B4:F6:F6:90:C3:5D:25`. Tidak ada client ID yang perlu disalin ke kode.

Cadangkan `android-app/rafeeds.p12` dan `android-app/signing.properties` di tempat pribadi. Tanpa keduanya APK tidak bisa diperbarui.

## Rilis

1. Naikkan versi di `package.json` dan `android-app/app/build.gradle`, lalu tulis perubahannya di `CHANGELOG.md`.
2. Jalankan `npm.cmd run build:app`. Kunci tanda tangan tetap di komputer pemilik dan tidak masuk GitHub.
3. Push `main`, letakkan APK sebagai `RaFeeds-vX.Y.Z-release.apk` di branch `rilis`, lalu push tag `vX.Y.Z`. Workflow memeriksa tes, versi dan sidik jari tanda tangan sebelum membuat rilis.

## APK demo Android (opsional)

Selain versi web/PWA, tersedia pembungkus demo offline Android di `android-demo/` (`id.rafeeds.demo`) untuk mencoba antarmuka dan pemutaran aset contoh langsung di HP tanpa internet atau akun Google.

Prasyarat: Android SDK (`platforms;android-35` dan `build-tools;36.0.0`), JDK (bisa diatur lewat `RAFEEDS_JDK` / `JAVA_HOME`), dan `ANDROID_HOME` jika SDK tidak berada di lokasi bawaan.

```powershell
npm.cmd run build:android
adb install -r RaFeeds-Demo.apk
```

Build ini memakai kunci pengembangan lokal di `.tmp/android/` yang diabaikan oleh `.gitignore`. Jangan menerbitkan kunci lokal tersebut untuk distribusi produksi.

## Drive opsional

Salin `.env.example` ke `.env.local` di mesin sendiri. Isi ID klien OAuth web, atur `VITE_ENABLE_DRIVE=true` dan daftarkan origin yang sesuai di Google Cloud. Google Picker bersifat opsional dan memerlukan konfigurasi tambahan pada [bagian 3 dan 4](13-SETUP-RILIS.md). Mulai ulang Vite atau build kembali setelah konfigurasi berubah. Jangan menaruh client secret, token atau cookie di berkas frontend.

Folder `RaKeepsake` milik akun dibaca otomatis. Akses web ke file yang dulu diunggah RaKeepsake bergantung pada izin yang diberikan. Lihat [matriks akses](07-DRIVE.md). Untuk file privat besar gunakan **Buka di Drive**. **Uji akses Range** hanya memeriksa dua byte di masing-masing dari tiga posisi.

## Aset

Semua aset siap pakai ada di `public/demo/` dan `public/icons/`. [Catatan aset dan prompt](ASET.md) mencantumkan asal gambar. Versi sumber disimpan di `artwork/`. Bila diperlukan, buat ulang aset dengan `node scripts/art.mjs` dan `python scripts/clips.py` dari root proyek. Skrip video membutuhkan Pillow dan imageio-ffmpeg. Aplikasi tidak menjalankan encoder di browser.

**Jangan masukkan kredensial ke chat.** Demo harus jalan tanpa akun Google. Saat perlu pengujian nyata, isi konfigurasi publik di mesin sendiri sesuai [panduan setup](13-SETUP-RILIS.md).

## Urutan baca

| Perlu apa? | Baca |
|---|---|
| Instruksi lintas agen dan ringkasan Copilot | [AGENTS](../AGENTS.md) · [Copilot](../.github/copilot-instructions.md) |
| Tujuan, prioritas dan batas produk | [01 · Produk](01-PRODUK.md) |
| Rute dan detail perilaku tiap layar | [02 · Layar dan alur](02-LAYAR.md) |
| Tampilan, tipografi, warna, gestur dan breakpoint | [03 · Desain](03-DESAIN.md) |
| Contoh komposisi layar dan skenario demo | [04 · Contoh visual](04-CONTOH-LAYAR.md) |
| Stack, batas modul dan struktur kode | [05 · Arsitektur](05-ARSITEKTUR.md) |
| Identitas kreator, album dan data lokal | [06 · Model data](06-DATA.md) |
| Izin Google dan uji akses backup | [07 · Akses Drive](07-DRIVE.md) |
| Pemindaian, sinkronisasi dan nama lama | [08 · Indeks](08-INDEKS.md) |
| Kesepakatan metadata dengan APK | [09 · Kontrak RaKeepsake](09-RAKEEPSAKE.md) |
| Pemutaran video, jaringan dan RAM | [10 · Media](10-MEDIA.md) |
| Instalasi, penyimpanan, keamanan dan privasi | [11 · PWA](11-PWA-PRIVASI.md) |
| Urutan implementasi dan syarat selesai | [12 · Tahapan](12-TAHAPAN.md) |
| Menyiapkan lingkungan sampai hosting | [13 · Setup dan rilis](13-SETUP-RILIS.md) |
| Skenario uji, perangkat dan bukti | [14 · Pengujian](14-UJI.md) |
| Data fiktif yang dapat dipakai ulang | [15 · Fixture](15-FIXTURE.md) |
| Sumber teknis dan asumsi terbuka | [16 · Referensi](16-REFERENSI.md) |

## Hasil yang mau dicapai

Begitu membuka aplikasi setelah tersambung, Git langsung melihat arsip terakhir. Foto bisa digeser, nama kreator bisa diketuk dan rekaman panjang bisa dilanjutkan. Drive tetap menyimpan file asli. Versi awal menyimpan progres di perangkat masing-masing. Sinkronisasi progres lintas perangkat punya tahap terpisah.

Tantangan pertama adalah membuktikan klien web bisa membaca file unggahan APK dan memutar video privat di kedua OS. Jangan menganggap nama folder atau login dengan email yang sama sudah membuktikan akses.
