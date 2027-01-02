# 10 · Media privat dan performa

## Pilih jalur sesuai kebutuhan

Uji video privat yang diizinkan sedini mungkin. Dukungan Range pada `files.get?alt=media` tidak menjamin pemutar browser bisa stream langsung. Tag video biasa tidak menyediakan cara umum untuk menyisipkan header Bearer di setiap request. Jangan menyisipkan token di `src`, URL atau query. Jangan membuat file publik.

| Jenis | Jalur awal | Jika gagal |
|---|---|---|
| Demo | Aset lokal dengan durasi diketahui | Laporkan kerusakan fixture. |
| Preview | File preview sah atau resize lokal dari foto kecil | Placeholder berdasarkan tipe dan rasio. Jangan ambil satu video asli untuk membuat tile. |
| Foto | Fetch terautentikasi mendekati viewport, batasi byte dan dimensi decode | Tawarkan muat versi asli bila aman atau Buka di Drive. |
| Klip kecil | Fetch dengan Authorization dan Blob URL sementara jika ukuran diketahui ≤8 MiB | Hentikan jika byte aktual melewati batas. Lepaskan URL saat selesai. |
| Rekaman panjang atau ukuran tidak diketahui | Jalur privat dengan Range yang sudah diuji | Tawarkan Buka di Drive bila tersedia. Jangan download seluruh file diam-diam. |

`thumbnailLink` Drive bersifat sementara dan bisa terkena batas CORS. Jangan simpan URL ini sebagai identitas tetap, mengandalkan akses langsung di tag gambar atau mengirim token ke host sembarang. Ukur ketersediaan thumbnail pada backup lama. Jika perlu, prioritaskan preview kecil yang dibuat RaKeepsake di masa depan.

## Percobaan streaming tanpa backend

Bungkus jalur ini di adapter yang bisa diganti. Aktifkan di produksi sesudah diuji di perangkat sasaran.

1. Tunggu halaman dikontrol service worker. Sediakan rute internal seperti `/__media/<id-lokal>`. Hanya terima GET/HEAD dari klien terdaftar pada origin yang sama. Jangan taruh ID Drive, URL atau kredensial di path. Tolak navigasi langsung dan permintaan tab lain.
2. Ikat permintaan dengan `clientId`, versi sesi, file yang disetujui dan lease aktif. Gunakan kanal pesan tervalidasi untuk meminta otorisasi sementara dari tab pemilik. Batasi hanya ke request bersangkutan. Tolak bila klien tidak dikenali, worker restart kehilangan konteks, akses hilang atau sesi berubah. Jangan menyiarkan token antartab.
3. Bentuk URL dari endpoint Drive tetap. Untuk satu range, gunakan `Range: bytes=start-end`. Tangani rentang terbuka dan suffix dengan ukuran valid. HEAD hanya memberi metadata sah. GET biasa tanpa range boleh meneruskan stream 200 bila aman dan bisa dibatalkan.
4. Untuk range, validasi upstream 206, awal, akhir, total serta MIME. Teruskan `Content-Range`, `Content-Length`, `Accept-Ranges: bytes` dan `Content-Type` secara benar. Gunakan `Cache-Control: private, no-store`. Jika header penting tak terbaca karena CORS atau upstream mengabaikan range, hentikan jalur tersebut. Jangan memalsukan status 206.
5. Rentang di luar ukuran file menghasilkan 416 dengan `Content-Range: bytes */N` bila ukuran diketahui. Jangan merakit multi-range sendiri. Uji `bytes=0-1`, seek ke tengah, mendekati akhir, pindah kartu dan putar ulang.
6. Alirkan body dengan backpressure. Jangan memakai `arrayBuffer()` atau `blob()` atas seluruh rekaman. Batalkan request saat seek, pindah kartu, ganti akun dan keluar. Jika token habis, simpan posisi dan minta otorisasi lagi. Pastikan identitas sama sebelum melanjutkan.
7. Uji worker terhenti, tab terpisah, Safari iOS, Chrome Android, mode terpasang dan kembali dari background. Fallback eksternal membantu pengguna tetapi belum memenuhi target pemutar internal M4.

## Bila diperlukan server pendamping

Catat temuan CORS, header, biaya transfer dan kompatibilitas terlebih dahulu. Usulkan backend same-origin kecil untuk otorisasi serta streaming hanya jika pendekatan statis tidak memadai. Dapatkan keputusan pemilik sebelum menambah layanan atau menerbitkan sesuatu.

Bila disetujui, pakai alur otorisasi server resmi dengan secret di server, sesi HttpOnly Secure terikat akun, proteksi CSRF dan pemeriksaan hak file pada setiap permintaan. Batasi endpoint Drive dan ID file terverifikasi. Proxy hanya meneruskan byte sesuai Range, mendukung pembatalan dan tidak menaruh media privat di CDN atau log. Uji 200, 206, 401, 403, 404 dan 416. Perbarui arsitektur dan privasi.

## Lifecycle pemutar

- Satu pemutar aktif per tab. Hentikan yang lama sebelum mengaktifkan berikutnya. Lepas elemen jauh, timer, handler dan `URL.revokeObjectURL` sesudah melepas sumber.
- Pakai `playsInline`, `muted`, poster dan `preload="none"` untuk kartu pasif. Pilih kartu paling terlihat setelah scroll stabil. Jika autoplay diblokir, tampilkan Putar. Suara hanya aktif setelah tindakan pengguna.
- Video panjang memakai kontrol native dahulu. Simpan posisi lokal setiap 10 detik, saat jeda, pindah rute dan `visibilitychange`. Tawarkan lanjut jika posisi ≥10 detik dan tersisa >15 detik. Tandai selesai saat berakhir. Jangan timpa progres dengan nol ketika player baru dimuat.
- Hemat data mematikan autoplay, prefetch video dan unduhan resolusi asli tanpa aksi. Mode normal mempersiapkan maksimal satu preview berikutnya jika jaringan memungkinkan.
- Periksa codec aktual. Uji MP4 H.264/AAC, file rusak dan codec yang tidak bisa diputar. Bedakan error jaringan dan decode.

## Format rekaman live dan audio (v0.13.0)

- WebView tidak bisa memutar MPEG-TS dan FLV, tetapi mendukung isinya (H.264 dan AAC). `src/media/remux.ts` memindahkan bingkai itu ke potongan MP4 tanpa mengubah isinya, dan `src/media/stream.ts` mengalirkannya lewat Media Source. Tidak ada library tambahan.
- Hanya sekitar 30 detik ke depan dan ke belakang yang disimpan di memori. Posisi byte dicari dengan beberapa pembacaan kecil serentak, karena satu permintaan Drive menunggu sekitar satu detik.
- Rekaman yang siarannya terputus bisa berisi loncatan waktu, durasi yang mustahil, nomor jalur baru, atau format yang berganti dari TS ke FLV di tengah file. Semuanya ditemukan di arsip nyata dan punya uji di `tests/unit/remux.test.ts` atau fixture buatan sendiri.
- Posisi dikirim sebagai `from` dan `length` di alamat `/media`, bukan header Range, karena WebView menghitung panjang respons dengan bilangan 2 GB.
- Di web, format TS dan FLV masih dibuka lewat Drive. Audio memakai pemutar video dengan sampul.

## Video YouTube dari Drive

- Video `yt_post` tetap berupa postingan. Beranda dan pratinjau tekan lama memakai thumbnail. Pemutaran dimulai saat dibuka, dengan pencatatan posisi seperti rekaman panjang. Sumbernya tetap Drive. Pemutar MP4 memakai dekoder perangkat tanpa melalui remux TS atau FLV.
- Di Android, mulai ukuran 2 GiB, panjang video melampaui batas `int` pada `InputStream.available()`. Elemen video memakai alamat lokal acak. Service worker khusus APK meneruskan Range ke halaman pemilik, yang memeriksa sesi dan versi lalu mengalirkan respons sesuai permintaan pemutar. Hanya skrip bawaan APK yang boleh menjadi worker video. Tidak ada token, ID Drive atau cache video di worker.
- `largeMp4.ts` meminta maksimal 16 MiB tiap kali melalui `from` dan `length`. Java menghitung posisi absolut dengan `long` dan memeriksa respons 206, `Content-Range` serta MIME. `RangeStream` hanya melihat panjang potongan. Tutup pemutar atau pindah posisi untuk membatalkan aliran yang ditinggalkan. Tidak perlu membuat Blob berukuran penuh atau memperbesar cache media.
- Web biasa mempertahankan batas 8 MiB untuk Blob dan menawarkan **Buka di Drive** untuk video besar. Uji di WebView HP tetap diperlukan untuk codec dan seek video panjang.

## Video MKV di Android

- Ketuk kartu MKV untuk memutar di layar video RaFeeds. Media3 memakai ekstraktor Matroska, dengan permukaan video di dalam area media. Panah kembali, menu bawah, posisi video dan gestur geser tetap dikendalikan oleh RaFeeds. Android memilih track dan dekoder yang tersedia. Browser biasa menyediakan **Buka di Drive**.
- Viewer memeriksa sumber, metadata, versi dan izin baca file sebelum membuka pemutar. Sumber data Media3 mengambil byte dari Drive dengan jendela 2 MiB dan posisi 64-bit. Java memeriksa respons 206, `Content-Range` dan MIME. Ekstraktor dapat membaca indeks seek di ujung file dan kembali ke awal tanpa harus memindai klaster berurutan. Pindah postingan, menutup pratinjau atau menyembunyikan RaFeeds menghentikan pemutar yang sedang aktif.
- Tekan-tahan kartu MKV atau YouTube MP4 untuk pratinjau bergerak. Media3 membaca Matroska atau MP4 dari Drive dengan permintaan rentang dan menempatkan permukaan di area kartu. WebView tetap menerima ketukan. Kontrol suara dan buka layar penuh berada di bawah gambar. Pratinjau mengikuti Hemat data dan preferensi gerakan, serta dihentikan saat ditutup atau dibuka penuh.
- Layar geser MKV mengukur area tengah untuk permukaan Media3. Toolbar, keterangan, aksi dan bilah waktu punya ruang tersendiri. Permukaan disembunyikan ketika dialog RaFeeds terbuka.
- Kemampuan seek mengikuti indeks pada kontainer. MKV dengan codec atau profil yang tidak didukung perangkat bisa gagal diputar. **Unduh** menyimpan MKV asli.

## Unduhan ke perangkat (v0.13.0)

- `SaveGate` menerima ID file saja. Nama, tipe, ukuran dan MD5 dibaca dari Drive, lalu file ditulis ke MediaStore. `DownloadManager` tidak dipakai karena menyimpan header token di basis datanya.
- Antrean satu per satu. Koneksi yang putus dilanjutkan dari byte terakhir, dan hasilnya dicocokkan dengan MD5. File yang gagal, dibatalkan, atau tertinggal karena aplikasi dimatikan dihapus.
- File di atas 10 MB memakai layanan latar depan `dataSync`. Android 15 membatasi jenis ini enam jam per hari.
- MIUI tidak selalu menampilkan tombol Batal di notifikasi, jadi tombol yang sama ada di dialog Unduh.
- File yang diunduh bisa dibaca aplikasi lain yang punya izin Galeri dan tidak ikut terhapus saat akun dikeluarkan.

## Perbaikan lokal setelah v0.13.0

### Pilihan unduhan album

- Ketuk **Unduh** di Beranda, detail, pemutar, layar penuh atau pratinjau tekan lama. Untuk album, dialog ringkas melayang di tengah layar dengan pilihan **Slide ini**, **Semua slide** dan **Batal**. Postingan tunggal di bawah 100 MB tetap langsung diunduh jika antrean kosong.
- Slide yang sedang dilihat terpilih saat dialog terbuka. Dari grid Beranda, gunakan posisi terakhir yang tersimpan atau slide pertama. Ketuk nomor slide di bawah judul untuk menampilkan deretan gambar kecil. Saat salah satu dipilih, deretan itu tertutup dan posisi di postingan tetap. Nomor, jenis dan ukuran ditampilkan jika diketahui.
- Pilihan mengikuti ID file saat sinkronisasi mengubah urutan slide. Bila file pilihan hilang, minta pengguna memilih ulang. Semua slide mengambil daftar media yang tersedia saat dikonfirmasi, dalam urutan album. Android menerima satu permintaan antrean per ID. Browser memulai unduhan terpisah dan dapat meminta izin mengunduh beberapa file.
- **Batal**, ketukan di luar dialog, **Kembali** atau Escape menutup pilihan tanpa memulai unduhan. Untuk menghentikan antrean yang sedang berjalan, gunakan **Hentikan unduhan**. Dialog memiliki entri riwayat sendiri di atas pratinjau atau layar penuh. Jalankan pilihan setelah entri ditutup agar pembukaan tautan unduh di WebKit tidak membatalkan navigasi kembali.

### Transfer dan pemutaran

- **Pemutaran TS dan FLV.** Pemutar mengukur kemajuan setiap respons dari posisi byte permintaan itu. Bila tidak ada data, pemutar mencoba lagi paling banyak tiga kali dengan jeda bertahap. Pesan “Sambungan media terputus.” berlaku untuk sumber yang gagal, termasuk saat WebView belum menerima metadata. Pemutar menunggu peristiwa `seeking` sebelum melewati celah pada posisi baru agar data lama tidak membatalkan lompatan mundur.
- **Unduhan Android.** `SaveTransfer` memeriksa status 206, posisi awal, akhir dan ukuran total pada `Content-Range`. Jika koneksi terputus, unduhan berlanjut dari byte pertama yang belum ditulis. Kegagalan menulis menghentikan transfer. Setelah selesai, ukuran dan MD5 (bila tersedia) harus cocok. Pada Android 10 ke atas, MediaStore baru menampilkan file setelah aliran keluaran berhasil ditutup.
- **Benturan nama di Android 8–9.** File dengan nama dan ukuran sama tetap dianggap sudah ada. Jika ukuran berbeda, aplikasi mencoba akhiran ` (1)`, ` (2)` dan seterusnya sebelum ekstensi. Pembuatan eksklusif dengan `CREATE_NEW` mencegah penimpaan jika aplikasi lain lebih dulu memakai nama itu. Bila unduhan gagal atau dibatalkan, hanya file yang berhasil dibuat oleh unduhan tersebut yang dibersihkan.

Untuk menguji tanpa akun Google atau HP, jalankan dari akar repo dengan JDK 17 atau lebih baru.

```sh
javac -encoding UTF-8 --release 17 -d .tmp/verify-yt/jvm android-app/app/src/main/java/id/rafeeds/SaveTransfer.java android-app/app/src/main/java/id/rafeeds/RangeStream.java tests/android/SaveTransferTest.java tests/android/LargeMediaTest.java
java -Xmx32m -cp .tmp/verify-yt/jvm id.rafeeds.SaveTransferTest
java -Xmx32m -cp .tmp/verify-yt/jvm id.rafeeds.LargeMediaTest
npm test -- tests/unit/remux.test.ts tests/unit/largeMp4.test.ts
```

## Anggaran awal yang harus diukur

| Ukuran | Target | Cara periksa |
|---|---|---|
| JavaScript awal | <200 KiB gzip untuk rute masuk demo | Jumlahkan JS produksi yang diperlukan sebelum interaksi termasuk chunk bersama. Laporkan SDK Google dan biaya setelah login terpisah. |
| Konten pertama | <2 detik pada demo standar | 5 cold loads, cache kosong, 10 Mbps turun, RTT 80 ms, CPU slowdown 4×. Laporkan median dan terburuk. Pisahkan OAuth dan scan. |
| Feed | 18 item per halaman, sekitar 36 kartu maksimum di DOM untuk daftar panjang | 50.000 metadata fiktif, scroll 100 kartu lalu kembali. Periksa DOM, heap dan posisi. |
| Video | Satu aktif, nol audio bocor | 30 swipe dan 10 pergantian rute. Cek elemen dan request tertunda. |
| Kelancaran | Mendekati 60 fps di layar 60 Hz | Ambil trace Android dan iPhone. Catat dropped frames dan tugas >50 ms. |
| Cache media sementara | Maksimal 100 MiB per instalasi jika ruang cukup | Hitung byte dan gunakan LRU. Laporkan shell, indeks, preferensi, Blob sementara dan offline pilihan secara terpisah. |

Angka di atas adalah target. Jika gagal, periksa waterfall, decode, virtualisasi, render dan ukuran dependensi. Catat kondisi pengujian ulang.
