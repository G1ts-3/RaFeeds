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

## Aplikasi Android dan sumber otomatis (26 Desember 2026)

Atas permintaan pemilik, sumber tidak lagi dipilih manual dan versi utama untuk HP menjadi APK `RaFeeds.apk` (`id.rafeeds`), terpisah dari demo `id.rafeeds.demo`.

- `src/data/drive.ts`: `locate()` mencari folder `RaKeepsake` milik akun pada setiap sinkronisasi awal dan menjadikannya sumber. Daftar centang dan konfirmasi sumber di `src/features/google.tsx` dihapus. Picker tetap ada sebagai cadangan bila dikonfigurasi dan folder tidak ditemukan. Scope tetap `drive.file`.
- `android-app/`: WebView hanya dilayani aset paket dan proxy GET Drive. Google memblokir OAuth di WebView, jadi login memakai Google Play Services. Token tetap di memori native, tidak masuk ke JavaScript. Email akun disimpan di preferensi app agar bisa tersambung sendiri saat dibuka lagi.
- Di APK, video dialirkan per rentang byte lewat `/media/`, tanpa batas 8 MiB. Foto tetap mengikuti batas lama. Seek melewati posisi 2 GB belum dijamin.
- `public/_headers`: `connect-src` ditambah `blob:` agar avatar dari foto Drive tidak diblokir CSP. Perubahan ini belum diterbitkan ke hosting.
- Kunci tanda tangan: `android-app/rafeeds.p12` dan `android-app/signing.properties`, diabaikan Git. Cadangkan keduanya. SHA-1: `39:97:0D:BC:1D:1A:95:09:9A:6D:34:91:1F:B4:F6:F6:90:C3:5D:25`.

Lulus: lint, typecheck, 20 dari 20 unit, 9 dari 9 E2E Chromium (demo), build APK debug dan rilis, uji `RangeStream` di JVM, serta 10 pemeriksaan bundel Android di Chromium desktop dengan proxy tiruan dan akun fiktif (`.tmp/app-check.mjs`).

**Uji di HP:** 0.1.0 dipasang pemilik di Redmi (Android 12) dan terbuka. Login ditolak Google dengan `UNREGISTERED_ON_API_CONSOLE` (logcat), tetapi app salah menampilkannya sebagai izin yang belum diberikan. Versi 0.1.1 meneruskan alasan dari Google. Setelah APK didaftarkan pemilik, login dan pembacaan arsip nyata berhasil. OAuth client Android untuk package dan SHA-1 di atas perlu dibuat di proyek Google Cloud yang sama dengan RaKeepsake.

## Versi 0.2.0 · cepat dibuka, geser, dan video acak (26 Desember 2026)

- **Buka ulang**: indeks akun terakhir tampil dulu, akun diverifikasi di latar (`verify()`), dan arsip dikunci bila izin dicabut atau akunnya berbeda. Tombol kembali menyembunyikan app. Pemeriksaan otomatis tidak menampilkan spanduk.
- **Sinkronisasi** (`src/sync/scan.ts`): perubahan file biasa diterapkan langsung. Pemindaian penuh hanya untuk perubahan folder, hasil tak pasti, atau permintaan manual. Penanda `built` memulihkan susunan yang terputus. `replacePosts` hanya menulis baris yang berbeda.
- **Media di APK**: `/thumb/` memakai pratinjau Drive, `/media/` mengalirkan video, `/prefetch/` menyiapkan sampai 2 MB awal video berikutnya. Cache privat maksimal 400 MB, dihapus saat keluar. Unduhan latar mengalah pada pemutar. Struktur folder tidak lagi diperiksa ulang per media, hanya saat sinkronisasi. Izin tetap diperiksa Drive per permintaan.
- **Video** (`src/features/queue.ts`): urutan acak baru setiap membuka menu, yang belum ditonton lebih dulu. Kembali dari profil melanjutkan urutan yang sama.
- **Gestur** (`src/ui/swipe.ts`): geser atas/bawah untuk video, samping untuk album, Story dan menu utama. Tombol panah disembunyikan di layar sentuh, tetap ada untuk pembaca layar dan mouse. Daftar bersambung otomatis tanpa tombol halaman.

Hasil: 22 unit, 9 E2E Chromium, 16 pemeriksaan bundel Android dan uji `RangeStream` lulus. Di Redmi (Android 12, jaringan sekitar 275 KB/detik, 10.730 file, 5.504 postingan): buka ulang setelah dimatikan paksa sekitar 1,3 detik sampai gambar tampil, menu Video 0,6 sampai 1,0 detik, geser ke video berikutnya 0,26 sampai 0,41 detik.

Batas: sentuhan yang dimulai saat animasi pindah menu (0,3 detik) belum selesai tidak terbaca. Video yang digeser sangat cepat sebelum sempat disiapkan tetap bergantung jaringan. 1.787 file belum bisa dipetakan ke kanal dari namanya. WebKit belum diuji ulang.

## Versi 0.3.0 · Beranda ala X, acak, dan bilah kaca (26 Desember 2026)

- **Ketuk langsung** (`src/features/lightbox.tsx`, `feed.tsx`, `player.tsx`): foto membuka layar penuh (geser, cubit, ketuk dua kali, tarik untuk menutup), video dan live langsung berputar dari posisi terakhir.
- **Putar otomatis** (`src/ui/focus.ts`): satu video tanpa suara, yang paling dekat tengah layar. Mati saat hemat data atau gerakan dikurangi. Di web dengan Drive tetap menunggu ketukan karena file harus diunduh utuh.
- **Acak murni** (`src/features/queue.ts`, `session.tsx`): Beranda, Jelajah dan Video. Bobot "belum ditonton lebih dulu" dari 0.2.0 dihapus atas permintaan pemilik. Urutan bertahan saat kembali dari halaman lain, diacak lagi lewat tombol muat ulang, tarik ke bawah, atau buka app. Jelajah punya Acak, Terbaru, Terlama.
- **Foto profil**: selalu bulat. Kanal tanpa foto memakai cuplikan video (hanya APK). Foto bisa diganti per kanal dari Profil, disimpan di perangkat (`Prefs.faces`). Penanda `built` versi 2 menyusun ulang indeks lama.
- **Akun Google**: `/me` di APK, `photoLink` di web (`img-src` di `public/_headers` ditambah `lh3.googleusercontent.com`, belum diterbitkan).
- **Bilah menu** (`src/ui/nav.tsx`): lensa kaca mengikuti jari, hanya transform dan opacity.
- **Antrean unduhan** (`DriveGate.java`): foto Beranda tidak lagi menunggu video. Tautan pratinjau diingat di memori.

Keputusan: foto profil asli dari media sosial tidak diambil otomatis karena AGENTS.md melarang scraping. Arsip tidak memuatnya (0 dari 10.730 item). Bila RaKeepsake kelak mengunggah `avatar_<handle>.jpg` atau `pp_<handle>.jpg` ke folder yang sama, importer sudah memakainya otomatis.

Hasil: 22 unit, 10 E2E Chromium, 16 pemeriksaan bundel Android dan uji `RangeStream` lulus. Di Redmi: 137 dari 137 kanal punya gambar, bilah yang ditahan median 16,7 ms per frame (p95 16,8, satu jeda 317 ms di sekitar pindah halaman), urutan Jelajah 0,12 sampai 0,24 detik, foto Beranda 0,8 sampai 1,4 detik, ketuk video 0,8 sampai 1,0 detik.

Belum diuji: pemilih foto profil di HP (baru di Chromium), cubit untuk memperbesar, tarik ke bawah untuk mengacak, dan WebKit. Sebagian pengukuran foto di HP terganggu karena HP sedang dipakai.

## Versi 0.4.0 · foto profil media sosial dan rilis publik (26 Desember 2026)

- Keputusan 0.3.0 soal foto profil diganti pemilik: pengambilan dari halaman publik diizinkan. `FaceGate.java` dan `FaceParser.java` membaca X (widget linimasa), TikTok, Instagram dan IDN tanpa login atau cookie, dengan User-Agent `RaFeeds/<versi>`. `src/data/faces.ts` mengatur antrean per situs dan mematuhi jeda dari situs. Foto disimpan di HP, disegarkan tiap 14 hari, dan dihapus saat keluar. Bisa dimatikan di Pengaturan.
- Urutan foto: pilihan pengguna, media sosial, lalu gambar arsip.
- README baru, panduan lama pindah ke `docs/PANDUAN.md`, `CHANGELOG.md`, aset dari `scripts/readme_art.py`, dan workflow `.github/workflows/release.yml`.

Perbaikan: tarik untuk mengacak kini juga berfungsi saat jari mulai di atas album.

Hasil: 22 unit, 11 E2E Chromium (termasuk cubit dan tarik untuk mengacak), 17 pemeriksaan bundel Android dan uji `RangeStream` lulus. Parser diuji dengan halaman publik NASA dan IDN. Di Redmi: Instagram 8 dari 8 kanal, IDN 1 dari 1, TikTok 5 dari 5 sampel berhasil. X berhasil untuk akun aktif dengan batas 30 permintaan per jendela waktu. Tiga sampel akun X punya linimasa publik kosong dan memakai gambar arsip.

Belum diuji: seluruh 77 kanal X sampai selesai, dan butir 0.3.0 yang belum diuji.

## Versi 0.5.0 · pembaruan dari aplikasi (26 Desember 2026)

- `UpdateGate.java`, `Versions.java` dan `src/features/update.tsx`: Pengaturan menanyakan rilis terbaru ke GitHub, mengunduh APK dengan progres, lalu membuka pemasang Android. Sebelum itu ukuran, SHA-256 dari GitHub, nama paket, versionCode dan tanda tangan dicocokkan. Unduhan hanya dari repo ini dan `*.githubusercontent.com`.
- Izin baru `REQUEST_INSTALL_PACKAGES`. Berkas dibagikan ke pemasang lewat FileProvider yang hanya mencakup `cache/update`.

Hasil: 22 unit, 11 E2E Chromium, pemeriksaan bundel Android dan uji `RangeStream` lulus. Di Redmi, build uji 0.3.9 menemukan rilis 0.4.0 dalam 1 detik, mengunduh 6,4 MB dalam 4,7 detik, lolos verifikasi, lalu membuka halaman izin.

**Pindah menu** (`src/ui/swipe.ts`): View Transition diganti. Elemen `main` lama yang asli dipindah ke lapisan `.ghost` dan bergeser bersama halaman baru memakai transform saja. `useArrived()` menunda isi di bawah layar dan pemutar video sampai geseran selesai. `useRows` menyimpan hasil terakhir di memori dan menu lain disiapkan saat senggang. Filter `ids` membaca langsung per kunci. Panel samping tidak dirender di bawah 1280 px. Di Redmi, jeda frame terpanjang per perpindahan sebelumnya 133 sampai 417 ms (13 perpindahan). Sekarang jeda saat geseran umumnya di bawah 45 ms, sesekali sekitar 100 ms saat Video pertama kali dibuka, dengan persiapan 22 sampai 180 ms sebelum bergerak.

Belum diuji: pemasangan sampai selesai setelah izin diberikan, karena izin harus dinyalakan pemilik.

## Versi 0.5.1 · tampilan tepi ke tepi (26 Desember 2026)

Di Android 15 ke atas header tertutup status bar. Penyebabnya padding dipasang pada WebView, yang mengabaikannya untuk isi halaman. `MainActivity` sekarang membungkus WebView dengan `FrameLayout` dan memasang jarak di sana. Android 11 sampai 14 memakai jalur yang sama. Bug ditiru di Redmi dengan memaksa mode tepi ke tepi pada kode lama, lalu hilang dengan kode baru. Ruang untuk keyboard juga diperiksa.

Belum diuji langsung di Samsung A15 atau Android 15.

## Versi 0.6.0 · caption, grid ala X, dan pratinjau tahan (26 Desember 2026)

- `src/domain/importer.ts` membaca caption dan nomor salinan di akhir nama file. `indexVersion` di `src/data/drive.ts` naik ke 4, jadi indeks lama disusun ulang tanpa memindai Drive.
- `src/features/feed.tsx`: kartu Beranda memakai grid 1 sampai 4 sel. Halaman postingan tetap memakai geseran satu per satu.
- `src/features/peek.tsx` berisi gestur tahan dan pratinjaunya. `src/ui/overlay.ts` dipakai bersama layar penuh supaya tombol kembali menutup lapisan dulu.
- Akhiran cap waktu 13 digit dan salinan seperti `_02 (1)` bukan caption. Berkas dengan cap waktu sekarang ikut tampil, sedangkan salinan tetap di daftar tinjauan.
- Angka dua digit setelah nomor slide dibaca sebagai nomor salinan. Caption yang isinya hanya dua digit karena itu tidak tampil.
- Hasil: 23 unit, 13 E2E Chromium, pemeriksaan bundel Android dan uji `RangeStream` lulus. Di Redmi: indeks 5.998 postingan tersusun ulang dalam sekitar 8 detik setelah dibuka, pratinjau foto dan video terbuka dari tahanan 0,9 detik, video di dalamnya berputar, dan tombol kembali hanya menutup pratinjau.
- Belum diuji dengan file bercaption sungguhan karena belum ada di Drive pemilik. Uji di Safari/WebKit dan Samsung A15 juga belum diulang.

## Versi 0.6.1 · animasi bilah menu (26 Desember 2026)

- Penyebab: `Shell` dipasang ulang di setiap navigasi, dan saat jari dilepas lensa dikembalikan ke menu lama sampai halaman baru siap. Di Redmi lensa terukur mundur sampai 0,6 tab.
- `src/app/App.tsx` dipecah menjadi `Shell` (bilah menu, tetap terpasang) dan `Page` (dipasang ulang per halaman). `src/ui/nav.tsx` selalu menganimasikan lensa dari posisi yang terlihat.
- Hasil: 23 unit dan 14 E2E Chromium lulus, termasuk uji arah lensa per frame. Di Redmi, 8 perpindahan lewat ketukan dan geseran tanpa gerakan mundur, dan rekaman layar diperiksa per frame. Samsung A15 belum diuji.

## Versi 0.7.0 · satu Story per profil, bilah menu menutup saat digulir (26 Desember 2026)

- Story: `profileKey` dan `storyRings` di `src/domain/model.ts` menggabungkan story per profil. Akun tertaut dihitung satu profil. `StoryPlayer` memutar semua story profil itu berurutan menurut waktu. Di Redmi: dari 29 lingkaran untuk 6 kanal menjadi 20 lingkaran, semuanya unik.
- `src/ui/nav.tsx` dan `src/style.css`: bilah menu menutup setelah 28 px ke bawah dan terbuka setelah 14 px ke atas, hanya lewat input pengguna dan pada lebar sampai 599 px. Header digeser dengan `transform`.
- Gulir: tanda dan foto profil pindah ke `src/app/store.ts` agar satu perubahan tidak menggambar ulang semua kartu. Deteksi kartu terlihat memakai `IntersectionObserver`.
- Penyusunan arsip dipecah: `assembleSoftly` memberi giliran ke layar tiap 6 ms, `allNodes` dan `replacePosts` membaca per potongan. Tugas terlama saat arsip disusun ulang turun dari 887 ms menjadi 73 ms.
- Hasil: 26 unit dan 15 E2E Chromium lulus, bundel aplikasi dan RangeStream lulus. Di Redmi (Android 12) lebar bilah 369→64→369 px dalam sekitar 310 ms, tanpa gerakan mundur dan tanpa tugas panjang. Jeda antar-frame terlama 49 ms.
- Belum diuji: Samsung A15 (Android 15), E2E WebKit, dan pemasangan pembaruan dari dalam aplikasi.

## Versi 0.8.0 · pemutar profil, halaman menu tetap hidup (26 Desember 2026)

- `src/ui/swipe.ts` dan `src/app/App.tsx`: halaman menu dipasang sekali (`useViews`) dan memegang lokasinya sendiri lewat `Routes location`. Peran tiap `main` ada di `data-at`: `on` (digulir), `side` (melayang, siap digeser), `off` (tidak digambar). Geseran mulai di kompositor, navigasi menyusul. Di aplikasi, halaman lain menunggu di samping layar dalam keadaan sudah tergambar (`park`). Halaman Video selalu baru supaya urutannya teracak. Di lebar 600 px ke atas halaman diganti langsung tanpa geseran.
- Rute `/lihat/:id` (`ReelPlayer`) memutar isi satu profil dengan urutan dan pilihan yang sama seperti grid. Story tetap memakai pemutar Story.
- Putar layar: `src/ui/turn.ts`, dan `/screen/landscape|portrait|auto` di `MainActivity.java`.
- Bilah menu yang tertutup ditangani di `touchend`. Ketukan sampai 450 ms setelah guliran turun hanya membuka bilah.
- Hasil: 26 unit dan 17 E2E Chromium lulus (F13 dan F14 baru), bundel aplikasi dan RangeStream lulus. Di Redmi (Android 12), jeda sebelum halaman bergeser turun dari sekitar 100 ms menjadi 33 ms (ketuk) dan 5 ms (geser). Frame hilang per perpindahan turun dari 2,5 menjadi 0,9 (ketuk) dan dari 3,6 menjadi 1,6 (geser). Jeda terlama masih 94 ms.
- Video yang belum sempat disiapkan mulai berputar setelah 2 sampai 3 detik saat koneksi HP lambat (RTT rata-rata 255 ms).
- Belum diuji: Samsung A15 (Android 15), E2E WebKit, putar layar di browser, dan pemasangan pembaruan dari dalam aplikasi.
- Diketahui: Story yang berisi lebih dari satu media (28 di arsip) hanya menampilkan media pertamanya.

## Versi 0.9.0 · Jelajah langsung putar, file `(1)`, kanal dari nama file (26 Desember 2026)

- `src/domain/importer.ts`: `original` memisahkan akhiran ` (1)` dari nama. Salinan dengan folder, nama asal dan ukuran yang sama masuk daftar tinjauan, sisanya tampil sebagai postingan sendiri. `guessed` mengambil kanal dari bagian depan nama untuk file di luar pola (platform `lain` bila awalan platformnya tidak ada). Kanal tebakan ditandai `guess` dan tidak dicari foto profilnya. `indexVersion` menjadi 5, jadi indeks disusun ulang tanpa memindai Drive.
- `Reel` sekarang membawa filter dan urutan, dipakai profil dan Jelajah. Koleksi masih membuka halaman postingan.
- Hasil di Redmi: file yang tampil naik dari 10.352 menjadi 10.774. 76 salinan berukuran sama tetap disembunyikan. Belum ada file di arsip ini yang memakai kanal tebakan, jadi bagian itu baru lulus tes unit.
- Penyebab unggahan manual tidak muncul sudah dibuktikan: Drive menjawab 404 ke RaFeeds untuk file unggahan manual dan 200 untuk file RaKeepsake di folder yang sama. Ini batas izin `drive.file`. Menaikkan izin ke `drive.readonly` menunggu keputusan pemilik dan perubahan di Google Cloud Console.
- Belum diuji: Samsung A15 (Android 15), E2E WebKit, dan pemasangan pembaruan dari dalam aplikasi.

## Versi 0.10.0 · izin baca untuk unggahan manual (26 Desember 2026)

- Pemilik menyetujui `drive.readonly` di aplikasi Android. `DriveGate.java`: mode `widen` menambah izin untuk akun yang sama, `file` memakai izin lama, `ask` dan `switch` langsung meminta izin baca. Pilihan disimpan di preferensi `wide`, jadi pemasangan lama tetap memakai `drive.file` sampai tombolnya diketuk. Versi web tetap `drive.file`.
- `drive.ts`: saat cakupan izin berubah, folder dibaca ulang sekali. Daftar perubahan Drive tidak menyebut file lama yang baru boleh dibaca. Pencarian folder dibatasi ke milik akun sendiri.
- Hasil: 28 unit, E2E Chromium, RangeStream dan pemeriksaan bundel aplikasi lulus. Skenario izin ditolak dan diberikan diuji dengan Drive tiruan.
- Pemeriksaan bundel untuk v0.9.0 sebenarnya berhenti di tengah dan terlewat. Penyebabnya skrip uji (navigasi tiruan tanpa kunci), bukan aplikasi. Setelah skrip dibetulkan semuanya lulus.
- Belum diuji: layar persetujuan Google yang asli, yang harus dijalankan pemilik. Samsung A15 (Android 15), E2E WebKit, dan pemasangan pembaruan dari dalam aplikasi juga belum.

## Pekerjaan lanjutan

Konfigurasi Drive hanya melalui `.env.local` sesuai [panduan setup](docs/13-SETUP-RILIS.md). Scope web tetap drive.file. Di Android, izin baca penuh baru dipakai setelah disetujui pengguna. Gunakan folder Kreator yang sudah ditinjau. Folder campuran dan Ruang Oshi tidak didukung. File tanpa bukti kanal ditampilkan dalam daftar tinjauan. Perbaikan pemetaan file tak dikenal secara manual masih terbatas. Cakupan perubahan Drive, konflik metadata lanjutan, pemulihan posisi setelah otorisasi ulang, dan pembaruan bertahap pada arsip besar masih perlu validasi.

Foto dan klip privat kecil dibatasi 8 MiB, dengan batas 2 MiB untuk pratinjau. Video besar atau ukuran tak diketahui tidak diunduh seluruhnya. Jalur internal khusus streaming privat belum tersedia. Shell dan gambar demo dapat digunakan offline setelah precache selesai, sedangkan video memerlukan koneksi ke server lokal. Belum ada publikasi, perubahan APK, penulisan file Drive, kredensial atau data pengguna nyata.

## Versi 0.11.0 · lompat 5 detik, tampilan bersih, Beranda hitam (27 Desember 2026)

- `src/ui/jump.tsx` memuat ketuk dua kali dan tombol tampilan bersih. Dipakai `player.tsx` (Video, `/lihat`, Live) dan `lightbox.tsx`. Pada video dengan kontrol bawaan, bagian tengah dan bilah bawah tetap milik browser. Story dikecualikan karena ketukannya berpindah Story.
- Beranda hitam: di aplikasi Android, `park()` menaruh halaman menu di samping layar dengan `transform`. Kembali lewat riwayat menampilkan halaman tanpa geseran, dan `put(el, 'on')` tidak membersihkan `transform` itu. Direproduksi di Redmi (`translate3d(-392px)` pada halaman yang tampil), diperbaiki di `src/ui/swipe.ts`.
- Pemeriksaan bundel aplikasi kini mencakup kembali dari video. Dengan kode lama hasilnya gagal (kiri -393 px), dengan kode baru lulus.
- `npx vitest run` 28 lulus, Playwright Chromium 18 lulus (F15 baru), tsc, ESLint, RangeStream dan pemeriksaan bundel lulus.
- Belum diuji: WebKit, Android 15, ketuk dua kali dengan mouse pada video berkontrol bawaan.

## Versi 0.11.1 · video Beranda bisa digulir, tepi layar (27 Desember 2026)

- `Card` menerima `reel`. Video yang diketuk dibuka di `/lihat/:id` dengan `clips: true`: filter dan urutan sama dengan linimasa, hanya postingan berisi video, dan album dimulai dari video yang diketuk. Halaman daftar yang tidak berisi video dilewati otomatis.
- Garis di tepi: `innerWidth` membulatkan lebar layar Redmi (392,73 px) menjadi 392, sehingga halaman yang menunggu di samping terlihat 0,73 px. `src/ui/swipe.ts` kini membulatkan ke atas dan memberi jarak 16 px untuk halaman yang menunggu. Diukur dari tangkapan layar sebelum perbaikan: baris tepi kanan Beranda 1.244, tanpa halaman sebelah 34.
- Halaman `/live/:id` tetap dipakai dari Lanjut menonton.

## Versi 0.12.0 · Koleksi digulir, video utuh, tanda tidak hilang (27 Desember 2026)

- `Library` dan `Continue` memberi `reel` ke `/lihat/:id`. `Filter.pinned` membuat sejumlah `ids` pertama tampil sesuai urutannya. `Mark` mendapat `favoriteAt` dan `savedAt`.
- Tanda: `refresh()` dulu menimpa tanda di layar dengan bacaan lama bila pengguna menandai di tengahnya. `recall()` menunggu penulisan yang berjalan lalu mempertahankan tanda baru. Penggabungan tanda untuk ID yang berpindah kini dibaca di dalam transaksi `replacePosts`, dan `moved` mengarahkan postingan lama di layar ke ID barunya.
- Pemeriksaan di Redmi (jumlah saja): 16 favorit, 4 simpanan, tidak ada yang kehilangan postingan.
- Pemutar memakai `contain` untuk semua media. `cover` hanya lewat tombol Penuhi layar.

## Versi 0.12.1 · Unduhan Telegram (30 Desember 2026)

- Sebab file tidak muncul: `scan()` mengulang pemindaian penuh bila ada perubahan di akhir pemindaian, lalu gagal setelah tiga kali. Unggahan yang masih berjalan selalu memicunya, dan sinkronisasi otomatis tidak menampilkan pesan. Kini perubahan file disusulkan dengan `merge()`. Folder yang tetap di tempatnya tidak lagi memicu pembacaan ulang pohon. `changes` meminta 1.000 baris per halaman.
- `telegram` di `src/domain/importer.ts` mengenali nama bawaan unduhan Telegram, dan kanalnya selalu `Telegram`. Salinan dengan nama asal dan ukuran sama tampil sekali. `indexVersion` 7 menyusun ulang postingan dari indeks yang ada tanpa membaca ulang Drive.
- Redmi (jumlah saja): 6.079 file Telegram terindeks. Kanal turun dari 3.139 ke 168. Tidak ada favorit atau simpanan yang kehilangan postingan.
- Hanya folder `RaKeepsake` yang dibaca. Folder Drive lain tidak ikut.
- Belum diuji: sinkronisasi di HP saat unggahan nyata sedang berjalan (baru lewat uji unit), Samsung A15.

## Versi 0.13.0 · Rekaman TS/FLV, audio, unduh ke HP (30 Desember 2026)

- Format baru: `src/media/remux.ts` dan `stream.ts` (Media Source), tipe baru di `importer.ts`, `mediaVersion` memicu satu pembacaan ulang penuh. Rincian di [docs/10](docs/10-MEDIA.md).
- Unduhan: `SaveGate.java`, `SaveService.java`, rute `/save/start`, `/save/state`, `/save/cancel`, dan `src/features/save.tsx`. Demo dan Drive web memakai unduhan browser.
- Redmi, Android 12 (jumlah saja): 35 rekaman live berputar dan melompat ke 50%, 95%, 10%. 17 audio berputar. Lompatan umumnya 1 sampai 6 detik, terlama 11 detik.
- Unduhan di Redmi: foto, video, MP3, M4A, TS dan video 37 MB tersimpan utuh menurut MD5. File yang sama tidak diunduh ulang. Unduhan 624 MB berjalan di latar, dibatalkan dari dialog, dan sisanya terhapus. Sisa unduhan setelah aplikasi dimatikan terhapus saat dibuka lagi.
- Otomatis: 45 uji unit, 21 E2E Chromium, pemeriksaan bundel aplikasi dan pemutaran fixture lulus. Langkah: `npx vitest run`, `npm run test:e2e -- --project=chromium`.
- Belum diuji: Samsung A15 dan Android 13 ke atas (izin notifikasi, batas waktu layanan), Android 8 dan 9 (izin penyimpanan), unduhan yang putus jaringan di tengah, tombol Batal di notifikasi, WebKit.

## Lanjutan 30 Desember 2026 · perbaikan lokal setelah v0.13.0

Rilis [v0.13.0](https://github.com/G1ts-3/RaFeeds/releases/tag/v0.13.0) sudah terbit dari `d6234a8`. Pemeriksaan API GitHub, `Get-FileHash RaFeeds.apk`, `apksigner verify` dan `aapt dump badging` mengonfirmasi paket lokal bertanda tangan `id.rafeeds` versi 0.13.0 (18) dengan SHA-256 yang sama dengan aset rilis, `4d9501f889d5d580862cf1de9cb35685cd5ef7c9114beb4ea8a42f031735fd50`. APK, tag dan rilis tersebut tetap utuh. Perubahan di bawah hanya ada di kode lokal.

- `android-app/app/src/main/java/id/rafeeds/SaveGate.java` dan `SaveTransfer.java` melindungi file lama saat nama bertabrakan di Android 8–9. Kode sebelumnya menimpa file fiktif yang berbeda ukuran dalam simulasi JVM. Sekarang nama diberi nomor dan pembuatan file harus eksklusif. Transfer memeriksa rentang, menyambung dari byte terakhir yang berhasil ditulis dan menghentikan unduhan saat gagal menulis.
- `src/media/stream.ts`, `src/features/player.tsx` dan `src/features/lightbox.tsx` membatasi percobaan ulang setelah respons kosong berulang dan membedakan gangguan koneksi dari kegagalan format. Timer yang melewati celah rekaman kini menunggu lompatan pengguna diproses. Di Chromium, lompatan FLV 48 → 18 detik sebelumnya kembali ke 47,95 saat timer berjalan sebelum peristiwa `seeking`. Setelah perbaikan posisinya tetap 18 lalu maju.
- `tests/android/SaveTransferTest.java`, `tests/unit/remux.test.ts` dan `tests/e2e/demo.spec.ts` menguji kasus di atas. F18 membandingkan byte unduhan foto dan video dengan sumber dan memeriksa tombol yang tersedia saat WebKit menolak MP4. [Panduan media](docs/10-MEDIA.md) memuat keputusan teknis dan perintah JVM.

### Hasil lokal dengan data fiktif

- Windows, Node 26.13.1, npm 11.20.0. `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` (47/47), pemeriksaan Prettier pada lima file TypeScript yang berubah dan `git diff --check` lulus.
- `javac --release 17` dengan Android SDK 35 dan kelas debug viewer yang ada berhasil mengompilasi kode unduhan di direktori sementara. Uji JVM mandiri menghasilkan `SaveTransfer OK` untuk sambungan terputus, rentang salah, disk gagal menulis, benturan nama, MD5 salah, duplikat dan pembatalan.
- Vite dengan Drive dimatikan, `vite build --outDir .tmp/verify-013/final`, lalu preview direktori itu di localhost port 4173 dan `playwright test --project=chromium --project=webkit`. Chromium 21 lulus. WebKit 9 lulus, 12 dilewati (10 memerlukan CDP dan 2 memerlukan pemutaran MP4). Tidak ada kegagalan pada putaran akhir. F18 juga lulus dua kali per browser dengan `--grep F18 --repeat-each=2`.
- `vite build --mode android --outDir .tmp/verify-013/viewer` dan simulasi lokal Playwright dengan respons Android tiruan. TS, FLV, TS terputus, gabungan TS/FLV dan MP3 dapat diputar dan diulang. Uji lompatan maju dan mundur lulus pada keempat video. Setelah 40.000 byte pertama, dua respons kosong diikuti data valid membuat video berputar kembali. Empat respons kosong berturut-turut menghentikan permintaan dan menampilkan “Sambungan media terputus.” Kasus V02 dan V03 dapat diulang dengan `npm.cmd test -- tests/unit/remux.test.ts`.

### Belum diuji pada perubahan lokal

Belum ada build atau pemasangan APK baru, uji MediaStore, izin penyimpanan Android 8–9, notifikasi Android 13 ke atas, putus jaringan nyata atau pemutaran ulang 52 berkas asli di HP. Hasil Redmi pada bagian v0.13.0 berasal dari sesi sebelumnya. Sesi lanjutan tidak mengakses Drive atau menghapus foto uji di HP.

## Lanjutan 30 Desember 2026 · sinkronisasi otomatis Drive di kode lokal

### Temuan dan perubahan

- Sebelum perbaikan, pemeriksaan berkala berjeda 5 menit dan pemeriksaan saat kembali aktif tertahan sampai 1 menit. Dalam simulasi setelah 5 menit, indeks sudah berisi 3 postingan tetapi Jelajah acak masih menampilkan 2. Beranda hanya menghitung tambahan dari pemeriksaan terakhir.
- `src/app/session.tsx` menjadwalkan pemeriksaan tiap 15 detik saat terlihat dan online, atau 60 detik dalam mode Hemat data. Saat kembali aktif atau online, pemeriksaan dapat langsung berjalan dengan jarak minimal 2 detik dari pemeriksaan sebelumnya. Permintaan manual menunggu pemeriksaan yang sedang berlangsung. [Panduan indeks](docs/08-INDEKS.md) mencatat penundaan setelah kegagalan dan batas cakupan sumber.
- `src/sync/scan.ts` dan `src/data/drive.ts` memakai kembali peta file sesi bila cursor cocok dengan indeks lengkap. Pemeriksaan tanpa perubahan tidak membaca seluruh tabel file. `src/data/db.ts` mengembalikan perubahan postingan dari transaksi yang sama. Jelajah acak memperbarui daftar, Beranda mempertahankan posisi dan menampilkan jumlah postingan baru dari beberapa pemeriksaan. Story dan slide tambahan tidak menambah hitungan tersebut. `src/ui/media.tsx` menjaga aliran video tetap terbuka ketika file lain masuk.

### Uji dan cara mengulang

- `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` lulus (48/48). Uji D04 di `tests/unit/data.test.ts` dan `tests/unit/drive.test.ts` mencakup perubahan saat scan, slide, Story, penghapusan, batas folder dan pembacaan indeks saat tidak ada perubahan. Prettier lulus pada delapan file TypeScript yang diubah dalam tahap ini.
- Dengan Drive dan Picker dimatikan pada build demo, jalankan `node node_modules/vite/bin/vite.js build --outDir .tmp/verify-013/autosync` lalu `node node_modules/vite/bin/vite.js preview --outDir .tmp/verify-013/autosync --port 4173 --strictPort`. Di terminal lain jalankan `npm.cmd run test:e2e -- --project=chromium --project=webkit`. Untuk mengulang khusus simulasi, gunakan `npm.cmd run test:e2e -- --project=chromium sync.spec.ts`.
- Playwright lulus 31 kasus (22 Chromium dan 9 WebKit), 13 dilewati di WebKit (10 membutuhkan CDP, 2 membutuhkan pemutaran MP4 dan 1 khusus simulasi WebView Android). Tidak ada kegagalan.
- `tests/e2e/sync.spec.ts` membangun viewer mode Android terisolasi. Chromium menggunakan waktu simulasi dan respons GET lokal. D04 dan simulasi G02 lulus untuk unggahan beruntun, tanggal lama, file di luar sumber, perubahan nama, penghapusan, jeda saat tersembunyi atau offline, Hemat data dan pemutaran TS. Saat respons otomatis ditahan, permintaan manual berikutnya berhasil mengambil unggahan susulan. Daftar folder hanya dipanggil satu kali saat awal.
- Uji tambahan dengan skrip lokal sementara `node .tmp/sync-check/interrupted.mjs <direktori viewer Android>` memutus dua permintaan perubahan berturut-turut. Jeda meningkat menjadi 30 lalu 60 detik. Setelah pulih, file muncul dan pemeriksaan kembali berjeda 15 detik tanpa pemindaian ulang.
- Pengukuran terpisah di Chromium desktop dengan jam nyata dan Drive tiruan, memakai `vite build --mode android --outDir .tmp/sync-check/viewer` dan skrip sementara `node .tmp/sync-check/load.mjs .tmp/sync-check/viewer`. Setelah 18.591 file fiktif dalam 19 halaman terbaca dan kartu pertama muncul, satu unggahan ditambahkan. Waktu tunggu menuju pemeriksaan 14,534 detik dan pemrosesan hingga tombol muncul 1,596 detik, total 16,13 detik. Postingan tampil di atas 158 ms setelah ketukan. Tidak ada permintaan daftar folder tambahan.

- Pengukuran ulang dengan viewer Android hasil tes akhir dan data fiktif yang sama menghasilkan 16,121 detik hingga tombol muncul, 119 ms setelah ketukan dan tetap 19 halaman daftar folder. `git diff --check` lulus dengan peringatan konversi baris LF ke CRLF di Windows.

### Belum diuji

G02 dengan unggahan asli RaKeepsake, akses Drive langsung, jaringan seluler dan siklus aplikasi di HP belum diuji. Waktu simulasi tidak menjamin latensi di HP. Unggahan manual memerlukan izin baca yang mencakup file tersebut di dalam folder sumber. Tidak ada perubahan izin akun, build APK, pemasangan atau publikasi pada tahap ini.

## Lanjutan 30 Desember 2026 · pilihan unduhan album di kode lokal

- Masalah terulang di Chromium dan WebKit. Menahan album di Jelajah lalu mengetuk **Unduh** langsung menyimpan satu file tanpa bertanya. Ketika album baru dibuka, file itu selalu slide pertama.
- `src/features/peek.tsx`, `feed.tsx`, `lightbox.tsx` dan `save.tsx` kini memakai pilihan yang sama. Deretan gambar kecil di `src/style.css` menandai slide aktif. Pilihan tetap mengikuti ID file saat slide baru masuk. Tombol unduh album tetap terlihat di atas video layar penuh ketika kontrol video menutupi bilah bawah.
- `src/ui/overlay.ts` dan `common.tsx` memisahkan dialog dari media di belakangnya. Kembali dan Escape menutup pilihan tanpa mengunduh. WebKit sempat membiarkan dialog terbuka saat tautan unduh dipicu bersamaan dengan Kembali. Unduhan sekarang dimulai setelah navigasi dialog selesai. `src/ui/swipe.ts` menunda pemeriksaan ukuran layar sampai dibutuhkan agar modul unduhan dapat diuji tanpa browser.
- Keputusan dan kriteria uji dicatat di [panduan media](docs/10-MEDIA.md) dan [F18](docs/14-UJI.md).

### Cara mengulang dan hasil lokal

1. Jalankan `npm.cmd run typecheck`, `npm.cmd run lint` dan `npm.cmd test`. Semuanya lulus, termasuk 48/48 tes unit dan pemeriksaan ukuran file kecil di `tests/unit/save.test.ts`. Prettier lulus pada 11 file kode dan tes yang berubah dalam tahap ini.
2. Gunakan perintah build dan preview pada bagian sinkronisasi di atas dengan direktori `.tmp/verify-013/album`. Jalankan `npm.cmd run test:e2e -- --project=chromium --project=webkit`. Hasil akhir 34 lulus (24 Chromium dan 10 WebKit), 14 dilewati di WebKit dan tidak ada kegagalan. Untuk mengulang kasus unduhan tambahkan `--grep F18`.
3. Di demo, tahan album Nara di Jelajah, geser ke slide kedua dan ketuk **Unduh**. Uji `tests/e2e/demo.spec.ts` memeriksa pembatalan, pilihan tunggal dan seluruh album. Empat hasil unduhan cocok dengan byte file sumber masing-masing. Dari grid dan layar penuh, slide keempat dan ketiga juga cocok. Dua skenario demo F18 lulus dua kali per browser dengan `--repeat-each=2`.
4. Di `tests/e2e/sync.spec.ts`, simulasi Android di Chromium menyisipkan foto saat dialog terbuka. Slide 6 berubah menjadi 7 dan ID pilihan tetap sama. Unduhan video saja mengirim hanya ID video. Unduhan seluruh album mengirim tujuh ID sesuai urutan, termasuk video TS.
5. Pemeriksaan tampilan di Chromium dan WebKit memakai 320 × 568, 360 × 640, 740 × 360 dan 1280 × 800, termasuk tema gelap dan teks 200% di layar terkecil. Tidak ada luapan horizontal dialog. Uji tambahan di pemutar Jelajah mengunduh foto ketiga dan tetap di posisi 3/4.

### Belum diuji

Belum ada build APK atau pengujian di HP dengan akun Google dan Galeri asli. Uji antrean berhenti pada permintaan ke antarmuka Android tiruan. Perubahan ini belum termasuk dalam APK v0.13.0.

## Lanjutan 30 Desember 2026 · dialog unduhan melayang

- Sesuai arahan pemilik, dialog unduhan bergaya iOS kini tampil di tengah layar. `src/ui/common.tsx` dan `src/style.css` menyediakan variasi tampilan khusus dialog ini. Dialog lain tetap memakai tampilan sebelumnya. `src/features/save.tsx` menampilkan **Slide ini**, **Semua slide** dan **Batal**. Gambar kecil baru dimuat setelah nomor slide diketuk.
- Untuk mencoba dari demo, buka slide ketiga album Nara dan ketuk **Unduh**. Ketuk nomor di bawah judul untuk mengganti slide. Pilih salah satu tindakan atau ketuk **Batal** untuk kembali ke slide ketiga. Lihat [panduan media](docs/10-MEDIA.md) dan [matriks uji](docs/14-UJI.md).
- `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` (48/48) dan Prettier pada lima file kode dan tes lulus. Gunakan prosedur build dan preview demo di bagian sinkronisasi dengan direktori `.tmp/verify-013/floating`. Hasil `npm.cmd run test:e2e -- --project=chromium --project=webkit` mencapai 34 lulus dan 14 dilewati di WebKit. Kasus F18 di `tests/e2e/demo.spec.ts` dan `tests/e2e/sync.spec.ts` memeriksa letak dialog, pemilih slide, pembatalan, byte hasil unduhan demo dan antrean Android tiruan.
- Pemeriksaan visual di Chromium dan WebKit mencakup 320 × 568, 360 × 640, 390 × 844, 740 × 360 dan 1280 × 800, tema terang dan gelap, serta teks 200% di layar terkecil. Dialog awal muat di semua ukuran tersebut. Ketukan di luar dialog dan tombol Batal menghasilkan nol unduhan.

### Belum diuji

Pengujian memakai media fiktif. Tampilan di WebView HP dan penyimpanan di Galeri asli belum diuji. Belum ada build atau publikasi APK baru.

## Versi 0.13.1 · 30 Desember 2026

Versi ini menyatukan perbaikan lokal setelah v0.13.0 di atas, termasuk sinkronisasi Drive, pemutaran TS/FLV, transfer unduhan dan dialog album melayang. Nomor versi di `package.json`, `package-lock.json`, `android-app/app/build.gradle` dan `README.md` diperbarui. Catatan untuk pengguna ada di `CHANGELOG.md`.

- `npm.cmd run typecheck`, `npm.cmd run lint` dan `npm.cmd test` lulus dengan 48 tes unit. Kompilasi dan uji JVM di [panduan media](docs/10-MEDIA.md) menghasilkan `SaveTransfer OK`. Hasil Playwright untuk antarmuka yang dikemas tercatat di bagian dialog unduhan.
- `npm.cmd run build:app` berhasil. `apksigner verify --verbose --print-certs` memverifikasi tanda tangan yang sama dengan versi sebelumnya. `aapt2 dump badging` menunjukkan paket `id.rafeeds`, versi 0.13.1 dan kode 19. Lima berkas JS/CSS di APK cocok dengan hasil Vite.
- `RaFeeds-v0.13.1-release.apk` berukuran 6.392.463 byte. SHA-256 dari `Get-FileHash RaFeeds.apk` adalah `b85f494716bc575cf5a8c3767c6b7a76c32ebd3311ae39dd5469484da3b360e8`. Prosedur publikasi memakai cabang `rilis` dan tag `v0.13.1` sesuai [panduan pengembangan](docs/PANDUAN.md).

### Belum diuji di perangkat

Pemasangan pembaruan di HP, unggahan Drive asli, izin penyimpanan, penulisan ke Galeri dan notifikasi unduhan di Android belum diuji untuk versi ini.

## Sinkronisasi otomatis di semua menu · 30 Desember 2026 · lokal setelah v0.13.1

- `src/app/session.tsx` dan `src/app/App.tsx` menjalankan pemeriksaan saat sesi siap, saat aplikasi kembali terlihat atau online dan 30 detik setelah pemeriksaan terakhir selesai. Hemat data memakai interval yang sama. Saat aplikasi tersembunyi atau offline, penjadwalan berhenti dan permintaan otomatis dibatalkan. Ketukan saat Drive masih sibuk mendapat satu pemeriksaan susulan. Sinkronisasi manual dan pemulihan indeks tetap tersedia di Pengaturan.
- `src/data/android.ts`, `src/data/db.ts`, `src/data/drive.ts` dan `src/sync/scan.ts` meneruskan pembatalan ke permintaan Drive, memverifikasi akun sebelum menerima perubahan indeks Android yang tersimpan dan memulihkan penanda yang rusak. Bila sebagian akses terbatas, perubahan file lain tetap dibaca sambil menunggu pemeriksaan ulang izin. Jeda setelah kegagalan berulang bisa mencapai 5 menit.
- `src/ui/common.tsx`, `src/features/feed.tsx`, `src/features/browse.tsx`, `src/features/player.tsx` dan `src/features/google.tsx` menyatukan tombol muat ulang, memperbarui petunjuk dan menyisipkan klip baru setelah video aktif. Beranda menampilkan tombol postingan baru pada pemeriksaan berkala dan mendahulukan unggahan saat dimuat ulang. Panduan diperbarui di `README.md`, `docs/08-INDEKS.md` dan `docs/14-UJI.md`.

### Pengujian dan reproduksi

- `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` dan Prettier pada file TypeScript yang diubah lulus. Sebanyak 51 tes unit lulus, termasuk simulasi akun berbeda, izin parsial dan pemulihan penanda di `tests/unit/drive.test.ts` serta `tests/unit/data.test.ts`.
- Build demo terisolasi dengan `node node_modules/vite/bin/vite.js build --outDir .tmp/verify-013/sync-final` berhasil. Pada preview lokal, `playwright test --project=chromium --project=webkit` menghasilkan 36 lulus dan 16 dilewati sesuai dukungan browser. Uji album Koleksi di WebKit sempat gagal sekali saat membuka album, lalu lulus pada tiga pengulangan terpisah serta pengujian lengkap terakhir. Penyebab awal belum terkonfirmasi.
- Untuk mengulang uji sinkronisasi, jalankan `npx.cmd playwright test tests/e2e/sync.spec.ts --project=chromium` dengan preview demo lokal. Tes membangun antarmuka mode Android dengan konfigurasi fiktif, mencegat permintaan jaringan dan mengatur jam simulasi. Keempat skenario lulus. Pemeriksaan perubahan biasa memakai satu pembacaan awal isi folder selama pengujian.
- Coba buka ulang arsip simulasi dengan file baru, ketuk **Muat ulang** di Beranda, Jelajah, Koleksi dan Video, lalu tarik ke bawah di awal Koleksi atau pada video pertama. Pastikan klip berikutnya tersedia tanpa mengganti aliran yang sedang diputar. Sembunyikan aplikasi selama 95 detik simulasi saat Drive masih menunggu, lalu tampilkan lagi. Tidak ada pemeriksaan selama tersembunyi dan pemeriksaan baru dimulai segera saat terlihat.

### Belum diuji

Pengujian menggunakan media lokal dan Drive fiktif. Perilaku WebView di HP fisik, kecepatan propagasi unggahan Google Drive asli dan proses penghentian aplikasi oleh Android belum diverifikasi.

## Versi 0.13.2 · 30 Desember 2026

Versi ini mengemas perubahan sinkronisasi di atas. Nomor versi diperbarui di `package.json`, `package-lock.json`, `android-app/app/build.gradle` dan `README.md`. Catatan pengguna ada di `CHANGELOG.md`.

- `npm.cmd run build:app` berhasil, termasuk pemeriksaan TypeScript dan Gradle `assembleRelease`. `npm.cmd run lint` dan `npm.cmd test` lulus dengan 51 tes unit.
- `apksigner verify --verbose --print-certs RaFeeds.apk` memverifikasi tanda tangan APK dan kecocokan sertifikat dengan rilis sebelumnya. `aapt2 dump badging RaFeeds.apk` menunjukkan paket `id.rafeeds`, versi 0.13.2 dan kode 20. Kelima berkas JS/CSS dalam APK identik dengan hasil build Vite Android.
- Berkas rilis `RaFeeds-v0.13.2-release.apk` berukuran 6.393.227 byte. SHA-256 dari `Get-FileHash RaFeeds.apk` adalah `b30e6eeca45c98df362a129b44eac8d17bdb9517b1231a12fe20adc5e7ee2fe0`. Publikasi menggunakan cabang `rilis` dan tag `v0.13.2` sesuai [panduan pengembangan](docs/PANDUAN.md).
- Pemasangan pembaruan dari v0.13.1 di HP dan sinkronisasi Drive asli belum diuji.

## Versi 0.14.0 · 1 Januari 2027

Mengganti logo resmi dengan identitas simbol **a** berekor bookmark serta wordmark **rafeeds.** bertitik mint, dan menambahkan animasi pembuka saat aplikasi pertama kali dibuka sesuai acuan paket merek dan video peluncuran pemilik.

### Perubahan utama

- `src/app/brand.json`, `public/icons/*`, `android-app/app/src/main/res/mipmap-xxxhdpi/rafeeds.png`, `android-app/app/src/main/res/values/colors.xml`, `index.html`, `scripts/art.mjs` dan [desain](docs/03-DESAIN.md): mengganti ikon aplikasi Web/PWA dan Android, warna dasar `#101416`, serta geometri simbol di konfigurasi merek.
- `src/ui/brand.tsx`, `src/ui/common.tsx`, `src/app/App.tsx` dan `src/style.css`: mengganti komponen `Logo` memakai SVG wordmark penuh untuk halaman awal, header HP dan bilah samping lebar, serta ikon simbol `a` untuk bilah sempit tablet (`600–959 px`). Menambahkan komponen `LaunchSplash` dengan animasi CSS/SVG murni tanpa elemen `<video>` (~1,2 detik animasi pembuka + crossfade 0,24 detik), menghormati tema Terang/Gelap dan `prefers-reduced-motion: reduce`, dan hanya berjalan sekali saat aplikasi pertama dibuka.
- `package.json`, `package-lock.json`, `android-app/app/build.gradle`, `README.md` dan `CHANGELOG.md`: menaikkan versi ke `0.14.0` (`versionCode` 21).

### Verifikasi dan cara mengulang

- `npx.cmd prettier --check` pada berkas yang diubah, `npm.cmd run lint`, `npm.cmd run typecheck` dan `npm.cmd run build` lulus. `npm.cmd test` lulus 51 dari 51 uji unit (4 berkas).
- Pengujian tampilan visual dilakukan dari tangkapan layar Chromium pada build demo terisolasi `.tmp/verify-014` (`envFile: false`) untuk fase animasi pembuka (tema gelap & terang, proporsi simbol awal ~23% lebar layar dan wordmark ~54%), halaman Mulai, Beranda 320 px/390 px, rail tablet 768 px dan desktop 1280 px.
- Uji E2E Playwright (`tests/e2e/demo.spec.ts` termasuk skenario baru `Logo baru dan animasi pembuka hanya berjalan saat pertama buka`, `tests/e2e/sync.spec.ts` dan `tests/e2e/touch.spec.ts`) pada build demo terisolasi `.tmp/verify-014`: 26 lulus + 1 gagal (`F07` saat eksekusi berurutan pertama karena riwayat belum kosong pada poll akhir, lalu `F07` lulus saat dijalankan ulang tersendiri `2,1s`) di Chromium (`workers=1`); `P03` dan `Logo baru` juga lulus di WebKit. Pada uji paralel sebelumnya (`workers=2`), `V03` di WebKit tidak terpicu error media lewat `page.route` karena pemutar WebKit Windows tetap memutar MP4 lokal.
- `npm.cmd run build:app` berhasil membangun `RaFeeds.apk` rilis. `apksigner verify --verbose --print-certs RaFeeds.apk` memverifikasi SHA-1 `39970dbc1d1a95099a6d34911fb4f6f690c35d25`. `aapt2 dump badging RaFeeds.apk` menampilkan `id.rafeeds`, `versionCode='21'`, `versionName='0.14.0'`.
- Berkas rilis `RaFeeds-v0.14.0-release.apk` berukuran 6.406.203 byte dengan SHA-256 `6a27166b1fbda6b2d5828cab5153e140cb0cf134469533b76daa4207b165def5`.

### Belum diuji

Tidak ada perangkat Android terhubung via ADB (`adb devices` kosong), sehingga pemasangan APK `v0.14.0` dan animasi pembuka langsung di WebView HP fisik serta pembaruan in-app dari `v0.13.2` belum diuji secara langsung.

## Video YouTube dari Drive · 1 Januari 2027

Perubahan lokal setelah v0.14.0. Saat mulai, `git status --short --branch` menunjukkan `main` bersih di `9029313`. Tidak ada perubahan pada aplikasi RaKeepsake, akun, isi Drive atau rilis GitHub.

### Berkas dan keputusan

- `src/domain/model.ts`, `src/domain/importer.ts`, `src/data/drive.ts`, `src/data/faces.ts` menambahkan platform YouTube, awalan `yt`, pengenalan nama lengkap maupun perkiraan, dan skema Zod. Spasi, garis bawah dan angka dalam judul didukung. Indeks versi 9 mengenali MP4 lama saat sinkronisasi dari metadata tersimpan. `src/data/db.ts` sudah menerima platform dari model. Skema IndexedDB dan ID postingan tunggal tetap. Tidak ada permintaan foto profil atau media ke YouTube.
- `src/app/App.tsx`, `src/features/browse.tsx`, `src/features/feed.tsx`, `src/features/peek.tsx`, `src/features/player.tsx`, `src/ui/common.tsx`, `src/ui/media.tsx` menampilkan nama kanal, ikon merah, label dan filter YouTube. Video `yt_post` tampil sebagai postingan, menunggu ketukan di Beranda dan mendukung lanjut menonton.
- `src/media/largeMp4.ts`, `src/pwa/video-worker.ts`, `tsconfig.json`, `tsconfig.worker.json`, serta `MainActivity.java`, `DriveGate.java` dan `SaveTransfer.java` di `android-app/app/src/main/java/id/rafeeds/` menangani batas panjang respons WebView. MP4 YouTube di Android mulai 2 GiB memakai Range lewat alamat lokal sementara dan aliran bertahap maksimal 16 MiB per permintaan Drive. Pemeriksaan Content-Range digunakan bersama dengan unduhan. Pembacaan awal untuk cache juga dibatasi sesuai panjang yang diminta.
- Pemeriksaan `lightbox.tsx`, `stream.ts`, `remux.ts`, `RangeStream.java`, `MediaCache.java`, `SaveGate.java` dan `SaveService.java` tidak memerlukan perubahan. Layar penuh memakai sumber yang sama. MP4 tidak melalui remux TS/FLV. Posisi absolut, ukuran dan penghitung unduh sudah 64-bit. Video besar tidak masuk cache penuh. Di browser biasa batas Blob tetap 8 MiB dengan pilihan buka lewat Drive.
- Uji ada di `tests/unit/data.test.ts`, `tests/unit/drive.test.ts`, `tests/unit/largeMp4.test.ts`, `tests/e2e/youtube.spec.ts` dan `tests/android/LargeMediaTest.java`. Panduan diperbarui di `README.md`, `docs/08-INDEKS.md`, `docs/09-RAKEEPSAKE.md`, `docs/10-MEDIA.md`, `docs/14-UJI.md` dan `STATUS.md`.

### Hasil verifikasi lokal

- `npm.cmd run typecheck`, `npm.cmd run lint`, Prettier `--check` untuk 17 berkas TS/TSX dan `npm.cmd test` lulus. Seluruh 57 uji unit lulus, termasuk perubahan indeks 8 ke 9 dengan favorit, simpan, posisi menonton dan kanal Instagram tetap utuh.
- Build Vite web dan Android terisolasi lulus. Playwright `test --project=chromium --project=webkit --reporter=list` pada preview demo lokal menghasilkan 39 lulus, 17 dilewati sesuai proyek, 0 gagal. Kasus YouTube di Chromium memakai server Drive fiktif dan klip pendek dengan data video di ujung MP4 virtual 9 GiB. Filter, halaman kanal, konfirmasi unduh, pemutaran, seek dan lanjut dari Koleksi lulus. Durasi 4 jam pada kartu berasal dari metadata simulasi.
- Perintah `javac --release 17` serta `java -Xmx32m` di [panduan media](docs/10-MEDIA.md) menghasilkan `SaveTransfer OK` dan `LargeMedia OK, 9663676416 bytes`. Uji sintetis memeriksa awal, tengah, akhir dan sambungan transfer pada 4 GiB + 123 byte. Buffer penulisan maksimal 128 KiB. Tidak ada berkas media 9 GiB yang dibuat.
- Gradle offline `:app:compileReleaseJavaWithJavac` dan `:app:assembleRelease` lulus. Build uji memakai aset dan direktori keluaran terpisah lewat `.tmp/verify-yt/build-test.gradle`. `apksigner verify` dan `aapt2 dump badging` memverifikasi sertifikat RaFeeds dan paket `id.rafeeds` versi 0.14.0 kode 21. Ketujuh aset JS/CSS identik dengan hasil Vite. SHA-256 `RaFeeds-YouTube-uji.apk` adalah `42f30d67c0ed26108a09e3dc8cbb617691168abf31774eb24f186912f99a9206`. Hash `RaFeeds.apk` lama tetap sama.

### Belum diuji dan langkah di HP

Belum ada login Drive nyata, pemutaran 4 jam di Android WebView, pengujian audio dan seek pada codec perangkat, atau penulisan 9 GB ke Galeri.

1. Pasang `RaFeeds-YouTube-uji.apk` sebagai pembaruan tanpa menghapus data. Bila memakai ADB, gunakan `adb install -r RaFeeds-YouTube-uji.apk`.
2. Pakai MP4 milik sendiri berdurasi minimal 4 jam di folder RaKeepsake pada akun yang sama. Contoh nama `yt_post_Nama Kanal_sabtu_12-12-2026_Judul Konser.mp4`. Buka RaFeeds dan muat ulang atau tunggu pemeriksaan otomatis tiap 30 detik.
3. Pilih **Jelajah → Filter → Platform → YouTube**. Cocokkan judul dan kanal. Putar, aktifkan suara dan geser ke 02:10:00, 03:55:00, dekat akhir, lalu kembali ke tengah. Periksa sinkronisasi gambar dan suara di setiap posisi.
4. Jeda di tengah dan buka **Koleksi → Lanjut menonton**. Periksa posisi dan pastikan favorit lama tetap ada.
5. Untuk memeriksa unduhan, gunakan Wi-Fi dan ruang kosong melebihi ukuran file ditambah 100 MiB. Ketuk **Unduh**, konfirmasi, putuskan jaringan sebentar lalu sambungkan kembali. Sesudah selesai, cocokkan ukuran di album RaFeeds dengan Drive dan putar bagian akhir dari Galeri.

## Perbaikan nama kanal YouTube · 1 Januari 2027

- Perbandingan lokal dengan importer rilis `9029313` mereproduksi keluhan pada tiga contoh nama berkas dari pengguna. Versi lama menyimpan `yt_post_` sebagai bagian nama kanal di Lainnya. Ketiga contoh sekarang menghasilkan nama kanal tanpa awalan, dengan ID postingan dan kanal tetap, termasuk dua file bernama sama. Tidak ada ID Drive atau nama asli yang dimasukkan ke fixture.
- `src/domain/importer.ts` membersihkan awalan yang juga bisa terbawa di metadata kreator atau berulang di nama file, lalu memakai kembali ID kanal lama di sumber yang sama jika belum ada kanal dengan nama bersih. `src/data/drive.ts` menaikkan indeks ke versi 10. Indeks 8 dan 9 yang terdampak dapat diperbaiki sebelum tampilan pertama dari metadata lokal saat sumber cocok, tanpa akses jaringan. Aturan dicatat di `docs/08-INDEKS.md`.
- `tests/unit/data.test.ts`, `tests/unit/drive.test.ts` dan `tests/e2e/youtube.spec.ts` memeriksa nama di Beranda, profil, filter dan pemutar, pengelompokan kanal, judul dengan emoji, metadata, serta pemulihan indeks offline. `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` (61/61) dan Playwright `test --project=chromium youtube.spec.ts sync.spec.ts` (5/5) lulus. Pemilih kolom Kanal pada uji awal diperbaiki agar memakai peran combobox, kemudian seluruh skenario terkait lulus bersama.
- Vite mode Android dan Gradle `:app:assembleRelease --offline` menggunakan direktori uji terpisah. `apksigner verify`, `aapt2 dump badging` dan perbandingan SHA-256 atas tujuh aset JS/CSS lulus. APK lokal `RaFeeds-YouTube-kanal.apk` memakai paket dan versi yang sama (0.14.0 kode 21), SHA-256 `f40390182918b79eb3d3ab4aae723ffe007600fdae8060eec2cdc78d910ecabd`. Kedua APK sebelumnya tetap utuh. Tidak ada publikasi GitHub.
- Uji ulang di HP dengan memasang APK kanal sebagai pembaruan tanpa menghapus data. Buka **Jelajah → Filter → Platform → YouTube** lalu periksa nama di profil, Beranda dan pemutar. Untuk `yt_post_bima_kota_jumat_01-01-2027_Wisata sore.mp4` nama kanal harus `bima_kota`. Pencarian Drive terhubung tidak menemukan contoh tersebut, sehingga perbandingan menggunakan nama file yang diberikan pengguna dan data sintetis. Pemasangan dan tampilan di HP dengan akun asli belum diuji.

### Uji di HP fisik · 1 Januari 2027

- Android 12, model M2010J19SG. `adb install -r RaFeeds-YouTube-kanal.apk` berhasil. `adb shell am start -W -n id.rafeeds/.MainActivity` membuka versi 0.14.0 kode 21 dan arsip yang sudah tersambung.
- D09 penamaan kanal lulus pada arsip asli. Buka **Jelajah → Filter → Platform → YouTube**. Label dan profil menampilkan `jawed` dengan dua arsip dalam satu kanal serta `stevany_supardi` dengan satu arsip dalam satu kanal. Pemutar menampilkan `jawed` dan posisi mencapai `00:19 / 00:19`.
- Pemeriksaan tampilan memakai `adb shell input` dan `uiautomator dump`. Uji fisik ini mencakup pemasangan, filter, nama kanal, profil dan satu klip 19 detik. Uji media empat jam dan penyimpanan berkas besar di Galeri masih tercatat terpisah.

## Foto profil YouTube di Android · 1 Januari 2027

- Pemilik mengizinkan foto profil kanal publik YouTube diambil otomatis. `FaceGate.java`, `YouTubeFace.java`, `src/data/faces.ts` dan `src/app/App.tsx` memakai pengaturan foto publik yang sudah ada. Foto dibaca dari metadata halaman kanal YouTube resmi. Jika nama arsip harus disederhanakan, hasilnya diterima hanya saat judul kanal cocok setelah normalisasi. URL foto dibatasi pada CDN profil YouTube. Pengambilan berhenti saat situs membatasi akses, tanpa mengirim token Drive.
- `src/domain/importer.ts` dan `src/data/drive.ts` menambahkan foto cadangan `yt_avatar_{nama kanal}` dari sumber Drive yang sama melalui indeks 11. Jika foto belum ditemukan, kanal menampilkan inisial. Foto yang dipilih pengguna didahulukan. Ketentuan dan format dicatat di `AGENTS.md`, `README.md` dan `docs/08-INDEKS.md`.
- `tests/android/YouTubeFaceTest.java`, `tests/unit/data.test.ts` dan `tests/e2e/youtube.spec.ts` menguji kecocokan identitas, penolakan alamat foto di luar CDN, antrean, dan foto cadangan pada sumber yang benar. `javac --release 17` dan `java ... id.rafeeds.YouTubeFaceTest` menghasilkan `YouTubeFace OK`. Typecheck, lint, 62 uji unit dan skenario YouTube Chromium lulus. Build Vite Android, Gradle `:app:assembleRelease --offline`, `:app:assembleDebug --offline`, tanda tangan APK dan kesesuaian aset lulus.
- Uji fisik di Android 12 memakai APK rilis lewat `adb install -r RaFeeds-YouTube-foto.apk`. RaFeeds mengambil dua foto secara otomatis. SHA-256 dua entri cache yang diperiksa lewat APK debug sementara sama dengan foto pada kedua halaman kanal resmi. APK rilis dipasang kembali dan berhasil dibuka. APK lokal memakai versi 0.14.0 kode 21, SHA-256 `be18b1af3befa13188d552cba5f6604494d63cf3a15626dffd37aa549cec2926`.
- Untuk mengulang uji, buka RaFeeds saat **Foto profil dari media sosial** aktif dan **Hemat data** mati, lalu buka profil kanal YouTube dari Jelajah. Tunggu antrean foto. Pengambilan pertama berhasil pada dua kanal. Pembaruan setelah cache kedaluwarsa dan ketersediaan untuk seluruh kanal lain belum diuji langsung.

## Pemutaran MKV di Android

- Tautan `releases/latest` di GitHub mengarah ke `v0.14.0` (`9029313`). Sejak rilis itu workspace menambahkan impor YouTube dari Drive, filter dan label kanal, pemutaran MP4 besar dan lanjut menonton, perbaikan nama kanal dan migrasi indeks, foto kanal YouTube otomatis, serta MKV.
- `src/domain/model.ts`, `src/domain/importer.ts`, `src/sync/scan.ts`, `src/data/db.ts` dan `src/data/drive.ts` mengenali MKV serta versi tipe media 2 yang menemukan ulang file lama. Sebelum membuka pemutar, viewer memeriksa metadata, versi, sumber aktif dan izin file. `src/ui/media.tsx`, `src/features/player.tsx`, `src/features/lightbox.tsx`, `src/features/feed.tsx` dan `src/features/peek.tsx` menyediakan alur **Putar MKV** setelah postingan atau rekaman dibuka.
- `MainActivity.java`, `DriveGate.java`, `MkvPlayer.java` dan `MkvRangeSource.java` membuka pemutar Android dengan jendela baca 2 MiB, offset 64-bit, play, pause serta seek. Jika satu frame melintasi batas jendela, byte diteruskan sampai pembacaan lengkap. `SaveGate.java` menyimpan file MKV dalam bentuk asli. Web biasa masih menyediakan buka di Drive. Dukungan codec dan seek bergantung pada perangkat serta metadata kontainer. Panduan ada di `README.md` dan dokumen 08–10 serta 14.
- `npm.cmd run typecheck`, `npm.cmd run lint` dan `npm.cmd test` lulus (63/63). Playwright Chromium `sync.spec.ts youtube.spec.ts` lulus (6/6), termasuk pengenalan MIME generik, ketukan untuk membuka MKV dan alur YouTube. Uji `MkvRangeTest.java` dengan JVM 32 MiB lulus untuk potongan yang terputus, pembacaan melintasi batas jendela, offset >4 GiB dan penutupan sumber.
- Build Vite mode Android dan Gradle offline `:app:assembleRelease` serta `:app:assembleDebug` lulus. Uji fisik pada Android 12 mula-mula tertahan saat peluncuran lewat Instrumentation. Aktivitas debug terisolasi berhasil membuka pemutar dengan sumber sintetis `testsrc2` H.264 dan sinyal uji AAC berdurasi 32,021 detik (2.794.951 byte). Frame 320×180 ter-render, track audio terdeteksi, waktu maju dan seek mencapai 28.000 ms. `RaFeeds-MKV.apk` kemudian berhasil dipasang sebagai pembaruan dan dibuka. Sertifikat RaFeeds dan tujuh aset JS/CSS diverifikasi. SHA-256 `1a8224845181c8339079e106404748fe982a935638ec8815a45b245029384b28`.
- Untuk mengulang, buka **Jelajah**, pilih postingan MKV dan ketuk **Putar MKV**. Jika berkasnya sudah ada sebelum pembaruan, tunggu pemindaian otomatis pertama. Pemutaran MKV dari Drive asli, codec lain dan unduhan MKV ke Galeri belum diuji langsung di HP.

### Pemeriksaan arsip JKT48 di Redmi 9T

- Pada APK lokal dengan MKV, pencarian `JKT48` di **Jelajah** dengan filter **YouTube** menampilkan satu video konser. Profil hasil pencarian berlabel **YouTube · jkt48** dan menunjukkan satu arsip. Pemeriksaan dengan `adb shell input` dan `uiautomator dump` juga menemukan profil Instagram dengan nama kanal yang sama. RaFeeds ditinggalkan pada profil YouTube JKT48.

### Perbaikan waktu mulai video MKV panjang di Redmi 9T

- Pemutar lama berhenti di **Memuat video MKV…** pada konser berukuran 9.320.787.919 byte berdurasi 4:10:46. Pemeriksaan terbatas dari arsip yang sudah tersambung memastikan Drive membalas `206` dan file berisi H.264 1080p dengan Opus. Log diagnostik menunjukkan pembacaan beruntun sudah melewati posisi 71 MB sekitar 50 detik setelah pemutar dibuka, tanpa gambar pertama.
- `android-app/app/build.gradle` menambahkan Media3 1.5.1 dan `MkvPlayer.java` memakai ekstraktor Matroska Media3. Pemutar membaca indeks cue di ujung berkas, mengambil awal video lalu memulai dekode. Sumber baca tetap memakai jendela 2 MiB, pemeriksaan rentang dan offset 64-bit. Log lokal mode debug pada `DriveGate.java` hanya berisi posisi byte, status dan MIME. Panduan pemutar ada di `docs/10-MEDIA.md`.
- Pada file konser yang sama, frame pertama muncul dalam 2,871 detik dan 3,085 detik pada dua percobaan Media3. Uji seek ke `02:10:00` merender frame berikutnya sekitar 2,404 detik setelah permintaan seek, dengan pembacaan dari posisi 4.865.873.862 byte. Pemicu seek sementara dihapus setelah APK debug tes dibuat. Pemutaran empat jam penuh tidak dijalankan.
- `npm.cmd test` lulus (63/63). Gradle `:app:assembleDebug` dan `:app:assembleRelease` lulus dengan artefak Media3 resmi. APK final `RaFeeds-MKV-fix.apk` memiliki SHA-256 `8b8ac33ea7404b0b6674645c39a6397ed0e7c7c1101b8df28f542a4d38f39239`. Tanda tangan, aset frontend dan pemasangan sebagai pembaruan pada Redmi 9T telah diverifikasi.

### Putar MKV dengan satu ketukan · 2 Januari 2027

- APK reguler diverifikasi pada file konser yang sama dengan mengetuk tombol **Putar MKV**. Media3 membuka dekoder H.264 dan Opus, serta SurfaceFlinger mencatat frame pada layar. Dari Jelajah, kartu sebelumnya membuka halaman video dengan tombol terpisah.
- `src/features/feed.tsx`, `src/features/peek.tsx` dan `src/ui/media.tsx` menghubungkan ketukan asli pada kartu ke pemutar. Niat putar disimpan dalam memori sesi dan dikonsumsi sekali. Tombol **Putar MKV** masih tersedia untuk membuka lagi setelah dialog ditutup. `tests/e2e/sync.spec.ts` mencakup ketukan dan navigasi mundur/maju.
- Typecheck, lint, 63 uji unit dan 6 uji Chromium lulus. Build Vite Android dan Gradle `:app:assembleRelease --offline` lulus. APK `RaFeeds-MKV-play.apk` terpasang di Redmi 9T dengan sertifikat dan aset terverifikasi. SHA-256 `4aa3b499ef9ad83920972b6a886009b57f4b81a2bb33d291f65f80757ce3604e`.
- Di APK reguler, cari JKT48 di **Jelajah**, pilih filter **YouTube**, lalu ketuk kartu konser sekali. Frame pertama teramati dalam 4,0 detik. Timestamp frame maju 3,18 detik pada sampel berikutnya dan dekoder Opus terinisialisasi. Bagian yang diukur merupakan awal video, hingga beberapa detik sesudah mulai. Perintah uji memakai `adb shell input tap`, logcat khusus proses RaFeeds dan `dumpsys SurfaceFlinger --latency`. Panduan satu ketukan diperbarui di `README.md`, `docs/10-MEDIA.md` dan `docs/14-UJI.md`.

### Pratinjau bergerak untuk MKV · 2 Januari 2027

- WebView Redmi menolak MKV H.264/Opus sebagai elemen video. `MkvPreview.java`, `MkvPlayer.java` dan `MainActivity.java` memakai Media3 pada permukaan di dalam area media kartu. WebView menerima ketukan. Kontrol suara dan layar penuh berada di bawah gambar. `src/data/db.ts`, `src/data/drive.ts`, `src/features/peek.tsx` dan `src/style.css` mengatur mulai, posisi, suara dan penghentian pratinjau. Satu ketukan di pratinjau membuka pemutar penuh, yang mulai dari awal.
- `npm.cmd run typecheck`, `npm.cmd run lint`, dan `npm.cmd test` (63/63) lulus. Playwright Chromium V05 di `tests/e2e/sync.spec.ts` memverifikasi tahan kartu, tutup pratinjau dan putar sekali ketuk. Dua uji Chromium `touch.spec.ts --grep tahan` juga lulus. Panduan diperbarui di `README.md`, `docs/10-MEDIA.md` dan `docs/14-UJI.md`.
- Pada Redmi 9T, tahan kartu konser JKT48 sekitar 700 ms. Media3 debug merender frame pratinjau sekitar 2,5 detik setelah pemutar dibuat. Ketuk gambar pratinjau satu kali. APK reguler melepas pemutar pratinjau, membuka pemutar penuh, dan mencatat 101 frame pada SurfaceFlinger. `RaFeeds-MKV-preview.apk` berhasil terpasang di HP, dengan sertifikat dan aset frontend diverifikasi. SHA-256 `8b9f7314bfa661504288702e6b36be81aa8cff0aab2a011208b538fdc646840e`.

### MKV di layar video geser RaFeeds · 2 Januari 2027

- Hapus dialog MKV terpisah. `MkvPlayer.java` menyediakan Media3 untuk permukaan video `MkvPreview.java`, yang dipasang dan ditutup oleh `MainActivity.java` lewat jembatan internal. Pada layar video, permukaan memakai area yang menyisakan ruang untuk navigasi, aksi dan bilah waktu. WebView tetap menerima input sehingga geseran dari area video berganti postingan. Pratinjau tahan kartu memakai jalur yang sama.
- `src/ui/mkv.ts`, `src/data/db.ts`, `src/data/drive.ts`, `src/ui/media.tsx`, `src/features/player.tsx`, `src/features/lightbox.tsx`, `src/features/feed.tsx`, `src/features/peek.tsx`, `src/app/App.tsx` dan `src/style.css` mengatur posisi, status dan kontrol MKV pada layar biasa. Menu **Beranda, Jelajah, Video, Koleksi** tersedia di layar geser pada tampilan HP. Pilihan video berikutnya mengikuti daftar aktif.
- `npm.cmd run typecheck`, `npm.cmd run lint` dan 63 uji unit lulus. Enam tes Chromium di `sync.spec.ts` dan `youtube.spec.ts` lulus, termasuk V05 yang menahan kartu, membuka MKV, memeriksa kontrol, berganti postingan dan menutup sumber lama. Build Android Vite, Gradle offline, tanda tangan dan kesesuaian aset lulus.
- Pada Redmi 9T, ketuk kartu konser JKT48 di **Jelajah** dengan filter **YouTube**. Panah kembali serta empat menu bawah terlihat dan posisi video maju. Sapuan ke atas dari tengah area video berpindah ke video YouTube lain, berdurasi 43:02 pada uji pertama. APK final `RaFeeds-MKV-geser.apk` terpasang dengan SHA-256 `e46995002702f099b43644e0d439638c4fd2f115143013eb66fb228ff55920ac`.

### Lapisan video, pratinjau YouTube dan filter Jelajah · 2 Januari 2027

- `src/features/player.tsx`, `src/ui/mkv.ts` dan `src/style.css` memisahkan kotak video MKV dari toolbar, keterangan, aksi dan bilah waktu. Kotak dijepit ke dimensi viewport sebelum dikirim ke Android. Di Redmi 9T ukuran CSS sempat membulat ke 393 px untuk viewport 392 px, sehingga pemutar menolak kotak dan waktu diam di 00:00. Permukaan bersembunyi saat dialog menutupi pemutar.
- `src/features/peek.tsx`, `src/data/drive.ts`, `MainActivity.java`, `MkvPreview.java` dan `MkvPlayer.java` mengaktifkan pratinjau YouTube MP4 Android dengan ekstraktor Media3, sumber baca rentang 2 MiB, pengulangan, dan kontrol di luar kotak video. Tekan-tahan MKV memakai jalur Matroska yang sama. Pratinjau berhenti saat ditutup.
- `src/features/browse.tsx`, `src/ui/common.tsx` dan `src/style.css` memindahkan pengaturan filter Jelajah ke panel mengambang bergaya iOS. Platform dan kanal, tanggal, serta sumber dikelompokkan. Tutup dengan **Selesai**, ketuk latar, atau gunakan Kembali Android. **Reset filter** mengembalikan pilihan awal.
- `npm.cmd run typecheck`, `npm.cmd run lint` dan `npm.cmd test` lulus (63/63). Playwright Chromium pada `sync.spec.ts`, `youtube.spec.ts`, `touch.spec.ts` dan `demo.spec.ts` lulus (30/30). Cakupan baru meliputi ukuran pecahan WebView 392,73 px, toolbar dan kontrol di luar permukaan, sembunyi ketika dialog terbuka, tekan-tahan klip MP4 9 GiB sintetis, serta pengaturan filter di panel. Uji F16 memakai navigasi pemutar yang diminta pada tahap sebelumnya.
- Build web dan Vite Android, Gradle `:app:assembleRelease --offline`, `apksigner verify`, `aapt2 dump badging` serta perbandingan tujuh aset JS/CSS lulus. `adb install -r RaFeeds-Jelajah.apk` berhasil di Redmi 9T. Versi 0.14.0 kode 21. SHA-256 `94ce2647f19d8db0ab1c5995267782559b6e157cf957cc1996297872f0bc2550`.
- Pada APK akhir di Redmi 9T, buka **Jelajah → Filter → Platform → YouTube → Selesai**. Ketuk kartu konser JKT48 sekali. Bilah waktu menunjukkan 00:59 setelah dijeda. Panah, empat menu bawah dan bilah seek terlihat. Sapuan dari tengah video membuka klip 17 detik. Kembali ke Jelajah dan tahan kartu sekitar 750 ms. SurfaceFlinger mencatat frame bergerak pada pratinjau MP4 jawed dan MKV JKT48. Tombol Kembali menutup panel Filter di Jelajah. Semua codec dan pemutaran empat jam penuh pada APK ini belum diuji.

### Penyesuaian pratinjau Peek, navbar imersif, dan tata letak pemutar YouTube/MKV · 2 Januari 2027

- **Jelajah & Grid YouTube** (`src/features/browse.tsx`, `src/ui/common.tsx`, `src/features/feed.tsx`, `src/ui/media.tsx`, `src/domain/model.ts`, `src/style.css`): popup filter mengambang bergaya iOS (`dialog.iosFilter`), picker berbasis `appearance: base-select`, dan grid 16:9 (`.gridMedia.wide`) saat hasil yang tampil semuanya YouTube lanskap agar tidak menyisakan ruang kosong di tile.
- **Pemutar video & MKV imersif** (`src/features/player.tsx`, `src/ui/nav.tsx`, `src/ui/mkv.ts`, `MainActivity.java`, `MkvPreview.java`, `src/style.css`): tombol aksi (avatar, favorit, simpan, unduh, putar/bisu) berada vertikal di sisi kanan untuk semua platform; permukaan `MkvPreview` mode putar penuh ditempatkan di indeks `0` di belakang WebView transparan dengan ukuran video asli terpusat; batas tinggi DPR pecahan pada `MainActivity.java` dilonggarkan agar koordinat WebView di Redmi 9T tidak tertolak; navbar bawah pada `/lihat/:id` dimulai terlipat (`.mini`) dan terbuka/menutup mengikuti arah guliran.
- **Pratinjau `.peek` responsif tanpa scroll** (`src/features/peek.tsx`, `src/style.css`): `.peekCard` memakai flex menyusut (`flex: 0 1 auto; min-height: 0; max-height: 100%`) dengan `.peekMedia` berbatas bawah `min-height: 120px`, kontrol bisu dipindahkan ke `.peekMenu`, serta `object-fit: contain` pada gambar/video pratinjau agar keseluruhan kartu dan menu muat di satu layar tanpa memotong video maupun memaksa gulir vertikal.
- **Lompat ±5 detik pada MKV** (`src/ui/jump.tsx`, `src/ui/mkv.ts`, `src/features/player.tsx`, `src/features/lightbox.tsx`, `tests/e2e/sync.spec.ts`): `useJump` kini menerima abstraksi target generik (`JumpTarget`) agar ketuk dua kali (maupun ketuk beruntun +5/+10/+15 detik) di sisi kiri/kanan berjalan untuk `nativeMkv` di pemutar geser (`Slide`) maupun `Lightbox` (`Clip`), bukan hanya elemen `<video>`. `useMkvSurface.seek()` memperbarui posisi lokal secara optimistik dan membatalkan pembaruan status polling lama agar slider, penanda waktu, dan ketukan beruntun tetap konsisten.
- **Perbaikan glitch saat pindah menu** (`src/style.css`, `src/ui/swipe.ts`, `src/ui/nav.tsx`, `src/app/App.tsx`, `src/features/player.tsx`):
  - `main[data-at='side'] .bar` memakai `position: relative; top: auto` agar header `sticky` pada halaman terguling tidak tergeser ganda oleh `bar.style.translate` ke tengah layar selama animasi pindah menu (`barY: 0` di Chromium dan setelah kembali ke Beranda di Redmi 9T).
  - `:is(.immersive, .shell) > nav:not(.mini) ~ main.full` menjaga posisi `.viewerBottom`, `.sideActions`, dan `.seek` tetap di atas navbar saat meninggalkan tab Video tanpa memicu animasi layout `bottom`/`padding-bottom` di tengah geseran (`html[data-slide]`).
  - Halaman swipes memakai latar eksplisit (`var(--bg)` untuk tab biasa dan `#070809` untuk `.swipes.full` selain MKV aktif) serta `Clips` merender `<div className="viewer" />` saat antrean masih dimuat agar tab Video tidak menampilkan kilatan putih kosong.
  - Penyiapan awal tab (`fill()` `400ms` / `150ms`), penyelarasan jeda `rAF` di `GlassNav` & `swipe.ts` (1 `rAF` saja), serta sinkronisasi `prefers-reduced-motion` (`matchMedia.addEventListener('change')`) untuk `Slide` terpasang latar sebelum `live`. `prepare` pada `Clips` menunggu hingga tab `Video` benar-benar dibuka (`live`).
- **Verifikasi setelah edit akhir**:
  - `npm run lint`, `npm run typecheck`, `npm test` (**63/63** unit test Vitest lulus), dan `npm run build` lulus.
  - Playwright Chromium: `tests/e2e/demo.spec.ts`, `tests/e2e/sync.spec.ts`, `tests/e2e/youtube.spec.ts` (**20/20** lulus); `tests/e2e/touch.spec.ts` terfilter `F02|F09|F10|F11|F12|F13|F14|F15|F16|F17` (**10/10** lulus; `F08` dikecualikan karena `.env.local` lokal mendefinisikan `VITE_GOOGLE_CLIENT_ID`).
  - `npm run build:app` membangun `RaFeeds.apk` (SHA-256 `AED70FBD8092ED50083C519812A4FDF61B96CAB162889ABE220FAE44EF9EEF96`), dipasang ke Redmi 9T (`957eb5310121`, `M2010J19SG`) lewat `adb install -r RaFeeds.apk`, dan dibuka (`ResumedActivity`, `id.rafeeds/.MainActivity`).
  - Uji alur pindah menu langsung di Redmi 9T (gulir Beranda → Jelajah → Koleksi → Video → geser ke Jelajah → Beranda): header kembali di puncak layar (`Muat ulang bounds=[797,83][932,218]`), seluruh perpindahan berjalan tanpa error `AndroidRuntime`/`RaFeeds` di logcat, dan `gfxinfo` mencatat `Slow UI thread` 1–4 serta persentil 90th `34–48ms` (kecuali satu jeda 150ms saat kembali memutar video Beranda di langkah terakhir). *(Pengujian fisik JKT48 MKV ketuk 2× kanan/kiri dan verifikasi frame-by-frame Chromium dilakukan sebelum penyesuaian akhir ini dan tetap tercakup di E2E `V05`)*.
- **Pengujian yang belum dijalankan pada rilis APK ini**: uji mata langsung oleh pengguna pada perpindahan menu nyata di Redmi 9T (termasuk transisi `.glass`), ketuk dua kali MKV di `Lightbox` album, serta pemutaran penuh empat jam tanpa henti.

## Hitung mundur durasi video pada Beranda & Preview

- **Berkas berubah**:
  - `src/features/feed.tsx`: menambahkan callback `onProgress?: (remaining: number) => void` pada `Inline` (`onLoadedMetadata`, `onPlaying`, `onTimeUpdate` menghitung `Math.max(0, Math.floor(v.duration - v.currentTime))`), state `left` + callback `tick` ter-memo + reset saat `!playing` pada `Card`, serta menjaga badge `.badge` (mode `tiled` dan `!tiled`) tetap menampilkan `00:00` saat `left === 0`.
  - `src/features/peek.tsx`: menambahkan state `left` + `tick` pada `Peek`, mereset `setLeft(undefined)` saat berpindah slide carousel, meneruskan `onProgress={tick}` ke `<Inline>`, serta menghitung sisa durasi dari `mkv.state.duration - mkv.state.time` untuk preview native `hasSurface` (`MkvPreview`), termasuk tampilan durasi video pada slide album.
  - `src/ui/mkv.ts`: menjaga interval polling `surface.state()` setiap `500ms` tetap berjalan saat mode `peek` (berhenti bila `error`) agar preview MKV/YouTube MP4 native terus melaporkan progres `time`.
  - `tests/e2e/demo.spec.ts` (`F09`, `F10`) & `tests/e2e/sync.spec.ts` (`V05`): menambahkan asersi hitung mundur badge Beranda (berkurang saat autoplay dan kembali ke `00:09` saat `scrollTo(0, 0)`), hitung mundur badge pada `Peek`, serta hitung mundur `.author` (`00:32` untuk `duration: 40, time: 8`) pada simulasi `Peek` native MKV/YouTube MP4.
- **Verifikasi setelah edit akhir**:
  - `npm run lint`, `npm run typecheck`, `npm test` (**5 file uji, 63/63 lulus**), dan `npm run build` (`dist/sw.js`, 35 precache entries `1533.28 KiB`) lulus.
  - Playwright Chromium: `tests/e2e/demo.spec.ts`, `tests/e2e/sync.spec.ts`, `tests/e2e/youtube.spec.ts` (**20/20** lulus); `tests/e2e/touch.spec.ts` terfilter `F02|F09|F10|F11|F12|F13|F14|F15|F16|F17` (**10/10** lulus; `F08` dikecualikan karena `.env.local` mendefinisikan `VITE_GOOGLE_CLIENT_ID`).
  - `npm run build:app` membangun `RaFeeds.apk` (SHA-256 `86DF8D76CCB35E03AD302E449878084C8F9D91CB7C4F399FF941A540A2FC43F1`), dipasang lewat `adb -s 957eb5310121 install -r RaFeeds.apk` (`Success`) ke Redmi 9T (`id.rafeeds/.MainActivity`).
  - Reproduksi & uji langsung di Redmi 9T:
    1. Buka Jelajah lalu tekan-tahan tile video berdurasi `00:14`: badge di pojok `Peek` dibaca tiap 2 detik dan berubah `00:08` → `00:01` → `00:07` (kembali menghitung mundur setelah loop).
    2. Di Beranda, gulir ke kartu video yang sedang autoplay (`@[902,636][976,672]`): badge di pojok berubah `00:06` → `00:08` → `00:00`, sedangkan badge tile di luar layar tetap statis (`00:12`, `00:07`, `00:14`).
    3. `logcat -d -s AndroidRuntime:E RaFeeds:E` kosong (0 error).
- **Pengujian yang belum dijalankan secara fisik**: hitung mundur `Peek` untuk pemutar native `MkvPreview` (MKV/YouTube MP4) di perangkat Redmi 9T secara langsung (baru terverifikasi lewat simulasi Chromium di `tests/e2e/sync.spec.ts` `V05`).

## Versi 0.15.0 · perbaikan fokus filter Jelajah & rilis GitHub · 2 Januari 2027

- **Perbaikan fokus filter Jelajah** (`src/ui/common.tsx`, `src/features/browse.tsx`, `src/style.css`, `tests/e2e/demo.spec.ts`):
  - `FilterRow` menghubungkan `<label htmlFor>` ke kontrol masing-masing (`useId()`) sehingga area kosong baris tidak memaksa fokus kembali ke kontrol saat disentuh, dan `onClickCapture` pada `<dialog className="iosFilter" tabIndex={-1}>` memindahkan fokus ke dialog ketika mengetuk area non-kontrol.
  - `finishControl` memindahkan fokus ke dialog setelah pilihan/tanggal diubah lewat sentuhan atau klik (tidak memutus pengetikan keyboard). CSS menyembunyikan ring fokus hijau saat `dialog.iosFilter:not([data-kb='true'])` sehingga pemilih tanggal maupun pembatalan (`BATAL` / `Escape`) tidak menyisakan tepi hijau, sedangkan navigasi keyboard (`Tab` / panah) menyalakan `data-kb="true"` dengan ring fokus `2px solid var(--accent)`.
- **Persiapan rilis & verifikasi `v0.15.0`** (`package.json`, `package-lock.json`, `android-app/app/build.gradle`, `README.md`, `CHANGELOG.md`):
  - `npm run lint`, `npm run typecheck`, `npm test` (**5 file uji, 63/63 lulus**), dan `npm run build` (`dist/sw.js`, 35 precache entries `1534.49 KiB`) lulus.
  - Playwright Chromium (`--workers=1`): `tests/e2e/demo.spec.ts`, `tests/e2e/sync.spec.ts`, `tests/e2e/youtube.spec.ts` (**21/21** lulus, termasuk kasus baru `Filter Jelajah tidak meninggalkan tepi hijau saat lepas fokus`); `tests/e2e/touch.spec.ts` terfilter `F02|F09|F10|F11|F12|F13|F14|F15|F16|F17` (**10/10** lulus; `F08` dikecualikan karena `.env.local` mendefinisikan `VITE_GOOGLE_CLIENT_ID`). WebKit (`--grep "Filter Jelajah"`) juga lulus pada kasus filter baru.
  - `npm run build:app` menghasilkan `RaFeeds.apk` (**6.947.120 byte**, SHA-256 `36E8B5390D3C0ED6ABA2B00E7E64AB458602018CB4CDA1CDEABD1205F75CB305`); `apksigner verify` memastikan sertifikat `CN=RaFeeds` dengan SHA-1 `39970dbc1d1a95099a6d34911fb4f6f690c35d25`, dan `aapt2 dump badging` menampilkan `id.rafeeds`, `versionCode='22'`, `versionName='0.15.0'`.
  - Uji langsung di Redmi 9T (`957eb5310121`, `adb install -r RaFeeds.apk` → `Success`): buka `Jelajah → Filter → Dari`, pilih tanggal lalu ketuk `SETEL` (`_r_1_-from` otomatis `focused="false"`, fokus pindah ke `AlertDialog`), lalu buka lagi → `BATAL` → ketuk sela baris (`focused="false"`, fokus tetap pada `AlertDialog`), dengan `logcat` bebas error.
- **Belum diuji secara fisik di perangkat pada `v0.15.0`**: uji mata langsung untuk menu transisi `.glass`, ketuk dua kali MKV di `Lightbox`, serta pemutaran penuh empat jam.
