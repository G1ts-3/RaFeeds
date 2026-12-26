# Status implementasi RaFeeds

**26 Desember 2026 · 0.1.0 · Windows**  
Demo lokal tersedia. Pengujian menggunakan data fiktif. Folder kerja awal kosong dan tidak memiliki riwayat Git. Build produksi di `dist/` belum diterbitkan.

| Tahap | Status | Bukti dan batas |
|---|---|---|
| M0 | Lulus lokal | Node 26.13.1, npm 11.20.0, Vite 7.3.8, React, TypeScript strict, Tailwind, Lucide dan React Router. Instalasi bersih `npm.cmd ci --offline --no-audit --no-fund` di salinan terpisah dan build berhasil. |
| M1 | Demo berfungsi | Enam kanal, delapan postingan dan sebelas media lokal. Empat gambar album, satu lanskap, dua Story, tiga klip, satu Live Replay berdurasi 48 detik. MP4 H.264/AAC, durasi dan dimensi diperiksa menggunakan PyAV. |
| M2 | Parsial | Klien OAuth web, Picker opsional, verifikasi identitas dan akses baca disiapkan. Tidak ada ID klien Google, akun uji atau file APK yang diotorisasi di proyek ini. Mode bawaan hanya demo. |
| M3 | Parsial | IndexedDB v3, isolasi akun, parser lama dan JSON v1, pemindaian bertahap dengan checkpoint, rekonsiliasi, alias postingan dan migrasi. Perubahan relevan memicu pemeriksaan ulang pohon terpilih. Kinerja terhadap Drive nyata belum diketahui. |
| M4 | Parsial | Manifest, ikon, service worker, shell offline, bantuan pemasangan dan notifikasi pembaruan. Pemutaran lokal diuji. Pembungkus Android WebView offline (`android-demo/`, `id.rafeeds.demo`) berhasil dibangun (`RaFeeds-Demo.apk`), dipasang via ADB, serta diverifikasi langsung pada perangkat Android 12 fisik (tampilan awal, feed beranda dan pemutaran klip MP4 vertikal via Blob). Video privat besar menggunakan tautan ke Drive. Pemutar privat dengan streaming Range belum diaktifkan. |
| M5 | Parsial | Lint, typecheck, unit, integrasi simulasi, build, preview dan E2E dijalankan. Belum memenuhi gerbang rilis perangkat fisik. |
| M6 | Ditunda | Fitur P1 dan P2 menunggu pengujian MVP serta prioritas pemilik. |

## Cara mencoba

Lihat [README](README.md) untuk instalasi dan perintah lengkap. Buka [preview produksi](http://localhost:4173/) atau [server pengembangan](http://localhost:5173/) saat server terkait aktif. Pilih **Coba demo**, buka slide 3 album Nara, ketuk namanya dan kembali. Favoritkan Bima dan simpan album Nara, kemudian muat ulang dan buka Koleksi. Buka Sore di studio, putar atau geser ke detik 12 dan kembali untuk memeriksa tombol Lanjut.

- `src/app`, `src/features` dan `src/ui` memuat sesi, navigasi, layar, kontrol, media dan tema. Geometri ikon serta nama ada di `src/app/brand.json`.
- `src/domain`, `src/data`, `src/sync` dan `src/media` memuat validasi, demo, penyimpanan, Drive dan batas unduhan. Perubahan penyimpanan memakai skema berversi. Pencarian membaca teks ternormalisasi per 512 entri dan hanya memuat baris postingan yang cocok. Daftar menggunakan kursor 18 postingan dengan tombol halaman.
- `src/pwa/sw.ts`, `vite.config.ts` dan `public/_headers` mengatur shell dan hosting. `scripts/`, `tests/` dan [catatan aset](docs/ASET.md) mendokumentasikan reproduksi dan media.
- Salinan Markdown dan ZIP spesifikasi tetap terpisah dari implementasi. Status di paket spesifikasi menggambarkan titik awal. Berkas ini memuat hasil sesi implementasi.

## Hasil pengujian

- `npm.cmd run lint`, `npm.cmd run typecheck` dan `npm.cmd run build` lulus. Rollup memberi peringatan anotasi komentar internal Zod. npm juga memberi peringatan deprekasi ESLint 9 dan dependensi transitif glob 11. Tidak ada penggantian versi paksa.
- `npm.cmd test` lulus **18 dari 18** uji Vitest. `npm.cmd run test:e2e -- --reporter=list` lulus **24**, dilewati **3**, gagal **0** pada preview di port 4173. Chromium 161.0.8219.4 dan Chrome 159.0.8154.113 masing-masing lulus 9. WebKit 27.2 Windows lulus 6. Dua kasus pemutaran dilewati setelah pemutar WebKit menolak file MP4 lokal. Percobaan tambahan WebM, MP4 baseline dan Blob juga gagal di mesin ini. Satu uji sentuhan memerlukan CDP Chromium. Penanganan format gagal diuji pada ketiga browser.
- [Mulai](docs/bukti/mulai.png) · [Beranda HP](docs/bukti/feed-390.png) · [Desktop](docs/bukti/feed-1440.png) · [Tablet gelap](docs/bukti/feed-768.png) · [Setelah gulir](docs/bukti/gulir.png) · [Profil](docs/bukti/profil.png) · [Jelajah](docs/bukti/jelajah.png) · [Video](docs/bukti/video.png) · [Koleksi](docs/bukti/koleksi.png) · [Teks 200%](docs/bukti/zoom.png). Ukuran lain di folder bukti mencakup 320×680, 360×800 dan 844×390.

| Kasus | Hasil | Cakupan |
|---|---|---|
| F01–F06 | Lulus demo | Akses lokal tanpa Google, album dan kembali, Story, taut/pisah kanal, favorit terpisah dari bookmark, pencarian dan reset. |
| F07–F08 | Parsial | Seek dan lanjut 00:12 lulus di Chrome dan Chromium. Tema, ukuran teks dan keyboard diuji. VoiceOver dan TalkBack belum diuji. |
| D01–D04 | Lulus simulasi | Handle, kalender, schema dan urutan, metadata terlambat, halaman kosong dengan token, crash, retry, rename, duplikasi dan perubahan akses. |
| D05–D06 | Parsial | Dua akar, pencabutan izin, hasil tak lengkap, abort dan respons 401/403/404/429/500 diuji dengan stub. Perpindahan kompleks pada pohon Drive nyata belum diuji. |
| D07 | Lulus sintetis | `npm.cmd run test:load` di IndexedDB Chromium. 50.000 ID unik, 200 kanal, 2.777 halaman penuh dan 14 baris terakhir. Tulis 4.400 ms, baca semua halaman 2.921 ms. Cari SIM-49999 mendapat satu hasil dalam 1.805 ms setelah optimasi, awalnya 13.691 ms. |
| G01–G03 | Terblokir untuk akun nyata | Perlu OAuth, sampel lama, anak/cucu folder, akses Picker, unggahan APK baru, uji penolakan dan sesi habis. |
| S01–S03 | Parsial | Uji respons terlambat dari A setelah pindah ke B, pembatasan sumber, tipe, ukuran, operasi GET dan header, penolakan isi aktif, cache demo dan pemeriksaan isi dist. Audit produksi dan pengujian private cache nyata belum dilakukan. |
| S04 | Parsial | Demo terkunci setelah keluar dan deep link tanpa sesi. Perlu uji pergantian akun di dua tab dan bfcache pada sesi nyata. |
| V01 V04 | Lulus pada Chrome dan Chromium | 30 geseran vertikal emulasi, 30 perpindahan keyboard, satu elemen video aktif, tahan Story, hemat data setelah reload dan reduced motion. Belum ada pengukuran audio fisik. |
| V02 V03 | Parsial | Simulator memeriksa tiga respons 206, rentang salah, respons 200 yang mengabaikan Range dan ukuran palsu. Kontrol Uji akses Range tersedia pada kegagalan video privat. Streaming privat dan seek aktual belum terverifikasi. |
| P01 | Parsial | APK demo offline `android-demo` (`id.rafeeds.demo`) telah dipasang via ADB dan diverifikasi di perangkat Android 12 fisik untuk layar mulai, beranda dan pemutaran video contoh. Pemasangan PWA dari Chrome Android, Safari iPhone/iPad fisik, login Google setelah terpasang dan rotasi belum diuji. |
| P02 | Parsial | Reload profil offline, shell, pemisahan cache dan penutupan sesi demo lulus. Upgrade antar-build saat menonton dan kondisi kuota habis belum diuji. |
| P03 | Parsial | Pengukuran di bawah. Heap, scroll 100 kartu pada indeks besar dan frame time pada perangkat fisik belum diukur. |

## Ukuran dan kinerja

- Build `index-DYsO8L4a.js`, total dist 6.313.799 byte. Laporan Vite menunjukkan JS awal 100,27 kB gzip ditambah 2,36 kB Workbox Window. Layar Jelajah, pemutar dan Drive dimuat terpisah masing-masing 3,40 kB, 4,02 kB dan 33,86 kB gzip. SDK Google tidak dimuat dalam demo.
- `npm.cmd run test:perf` mengukur navigasi ke sesi demo sampai gambar pertama selesai didekode, dengan lima konteks Chromium baru, 390×844, 10 Mbps, latensi 80 ms, CPU diperlambat 4×. Hasil 2.134, 1.058, 1.222, 1.731 dan 1.103 ms. Median 1.222 ms, terlama 2.134 ms. Satu pengukuran melebihi sasaran dua detik.
- Beranda berisi 306 elemen DOM, 6 artikel dan 0 elemen video sebelum membuka pemutar. Plugin mencatat 34 entri precache (1.392,24 KiB), Cache Storage aktif berisi 30 permintaan unik. Tidak ditemukan MP4 atau permintaan Google di cache. Dokumen, ZIP, env dan source map tidak ikut dist.

## Pembaruan APK demo Android & UX sosial / Drive

- `android-demo/MainActivity.java`: mengganti lambda `OnApplyWindowInsetsListener` dengan anonymous class `View.OnApplyWindowInsetsListener` agar kompatibel dengan kompilasi `javac -bootclasspath android.jar`, serta menambahkan pencatatan error WebView (`RaFeeds`).
- `android-demo/build.mjs`: mengemas aset web ke `base.apk` memakai `jar` dengan pemisah path `/` agar aset JS, CSS, gambar dan video terbaca oleh `AssetManager` di Android saat dibangun di Windows.
- `src/domain/importer.ts`, `src/domain/model.ts`, `src/data/db.ts`, `src/data/drive.ts`: mendukung format nama berakhiran slide/bagian `_{NN}` serta pola live IDN/Showroom pada arsip, mengelompokkan slide berurutan ke satu album carousel, memilih `avatarAsset` foto per kanal dari arsip terkait, serta menambahkan `discover()` untuk mendeteksi folder `RaKeepsake` secara otomatis.
- `src/features/google.tsx`, `src/app/App.tsx`, `src/app/session.tsx`, `src/ui/common.tsx`, `src/ui/media.tsx`, `src/features/feed.tsx`: otomatis memilih folder `RaKeepsake` saat terdeteksi lewat `drive.file`, langsung masuk ke Beranda dengan sinkronisasi awal, merender avatar foto Drive melalui thumbnail cache memori per sesi (`160×160`), dan menambahkan scroll-to-top halus.
- `src/style.css`: navbar mengambang bergaya iOS frosted glass (`backdrop-filter`), header kaca tembus pandang, cincin Story gradien, dan mikro-interaksi ramah `prefers-reduced-motion`.
- Perintah terverifikasi: `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd test` (**19 dari 19** uji Vitest lulus), `npm.cmd run test:e2e -- --project=chromium` (**9 dari 9** uji Chromium lulus pada build mode demo), dan `npm.cmd run build` (build produksi terpasang di Cloudflare Workers `rafeeds`). Uji Drive nyata dengan akun pengguna dan pemasangan PWA di HP dijalankan langsung pada perangkat pengguna.

## Pekerjaan lanjutan

Konfigurasi Drive hanya melalui `.env.local` sesuai [panduan setup](docs/13-SETUP-RILIS.md). Scope awal drive.file tidak dinaikkan otomatis. Gunakan folder Kreator yang sudah ditinjau. Folder campuran dan Ruang Oshi tidak didukung. File tanpa bukti kanal ditampilkan dalam daftar tinjauan. Perbaikan pemetaan file tak dikenal secara manual masih terbatas. Cakupan perubahan Drive, konflik metadata lanjutan, pemulihan posisi setelah otorisasi ulang, dan pembaruan bertahap pada arsip besar masih perlu validasi.

Foto dan klip privat kecil dibatasi 8 MiB, dengan batas 2 MiB untuk pratinjau. Video besar atau ukuran tak diketahui tidak diunduh seluruhnya. Jalur internal khusus streaming privat belum tersedia. Shell dan gambar demo dapat digunakan offline setelah precache selesai, sedangkan video memerlukan koneksi ke server lokal. Belum ada publikasi, perubahan APK, penulisan file Drive, kredensial atau data pengguna nyata.
