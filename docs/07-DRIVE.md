# 07 · Google Drive dan izin pengguna

## Uji pertama yang menentukan kelayakan

Dokumentasi RaKeepsake sebelumnya menyebut integrasi Android dengan `drive.file`. Susunan folder, ekspor metadata dan akses klien baru pada backup aktual belum diverifikasi. Jangan mengunci implementasi ke satu nama folder.

Buat OAuth client **Web application** untuk RaFeeds. Jika pemilik mengelola proyek Google Cloud APK yang sama dan kedua klien merupakan bagian dari aplikasi yang sesuai, uji klien web terpisah di proyek itu. Pertahankan klien Android, package dan signing yang ada. Dukungan otorisasi lintas klien tidak menjamin seluruh arsip lama terlihat. Jika memakai proyek lain, uji lagi dari awal.

| Langkah | Bukti yang dicari | Jika gagal |
|---|---|---|
| 1. Pilih akun uji dan sumber yang sah | Identitas akun terkonfirmasi. Pengguna tahu minimal satu file lama dari APK. | Minta pengguna memilih akun yang benar melalui UI. |
| 2. Cek file APK lama dengan `files.get` dan daftar isi sumber | Identitas yang dicari hadir dalam hasil dan metadata dapat dibaca. | Bedakan salah akun, izin, file hilang dan salah root. |
| 3. Pilih satu file lewat Google Picker | File pilihan terbaca tanpa membuat link publik. | Periksa API, nomor proyek, origin, izin dan pembatasan key. |
| 4. Uji folder serta satu file anak dan satu cucu | Catat apa yang benar-benar muncul di tiap tingkat. | Pilihan folder saja tidak membuktikan izin atas isi rekursif. |
| 5. Biarkan APK mengunggah satu file uji normal | File dapat muncul lewat sinkronisasi tanpa dipilih manual. | Beri status “Hanya file pilihan”. Tandai impor otomatis belum lolos. |
| 6. Baca media privat dan coba seek | Byte, MIME dan posisi sesuai di Chrome Android serta Safari iOS. | Ikuti [tes streaming](10-MEDIA.md). |

Lakukan dengan materi uji yang sah. Catat jumlah dan status anonim. ID, nama pribadi atau token jangan disalin ke hasil tes. Jika belum ada akun atau konfigurasi, implementasikan stub dan tandai kasus nyata belum diuji.

## Kebijakan scope

| Scope | Tujuan | Keputusan |
|---|---|---|
| `https://www.googleapis.com/auth/drive.file` | File yang diotorisasi untuk aplikasi | Pilihan awal. Scope secara teknis memungkinkan tulis pada file tertentu. Batasi adapter sumber ke operasi baca. |
| `https://www.googleapis.com/auth/drive.readonly` | Baca seluruh Drive yang dapat dijangkau pengguna | Scope restricted, cakupannya luas. Pertimbangkan hanya jika otomatisasi seluruh backup penting, izin sempit terbukti kurang dan pemilik menyetujui implikasi serta persyaratan Google. |
| `https://www.googleapis.com/auth/drive.appdata` | Preferensi terpisah milik aplikasi | Opsional P1 setelah tindakan pengguna yang jelas. |

Terbukti pada 26 Desember 2026: file yang diunggah pengguna sendiri lewat aplikasi Drive ke folder RaKeepsake menghasilkan 404 dengan `drive.file`.

Pada tanggal yang sama pemilik menyetujui `drive.readonly` untuk aplikasi Android. Pengguna lama menaikkannya sendiri lewat tombol di halaman Sumber. Versi web tetap `drive.file`.

Jangan otomatis menaikkan izin. `drive.metadata.readonly` saja tidak cukup untuk pemutaran file. Jangan tambahkan scope Drive penuh. Filter root di aplikasi membatasi apa yang diproses. Izin OAuth di sisi Google tetap mengikuti scope yang diberikan.

## Alur aplikasi web

1. Muat script resmi Google Identity Services sesaat sebelum tombol sambung siap. Saat klik, gunakan `google.accounts.oauth2.initTokenClient` dan `requestAccessToken()`. Periksa callback error, scope aktual dan waktu kedaluwarsa. Jangan menganggap pop-up selalu berhasil.
2. Simpan access token sementara di memori tab. Jangan simpan client secret, refresh token atau token di browser storage, URL, server log atau variabel Vite. Alur ini tidak menjanjikan refresh tanpa interaksi.
3. Panggil `GET https://www.googleapis.com/drive/v3/about?fields=user(permissionId,displayName,emailAddress)` dengan Authorization Bearer dari memori. Gunakan hasil untuk mengikat sesi ke namespace lokal. Pisahkan tampilan identitas dari keputusan otorisasi. Jangan mengandalkan ID dari input pengguna.
4. Cari folder `RaKeepsake` yang terlihat oleh aplikasi dan jadikan sumber tanpa pemilihan manual (keputusan pemilik, 26 Desember 2026). Picker hanya cadangan bila folder tidak ditemukan. Validasi metadata lewat API dan batasi pengindeksan ke folder itu.
5. Jika hanya file individual dapat dibaca, daftarkan mode `selected-files`. Jika root dan turunannya dapat dibaca, daftarkan mode `folder` dengan cakupan hasil aktual. Sediakan rincian tentang keterbatasan otomatisasi.
6. Ketika token habis, hentikan request baru, simpan progres lokal, tutup akses media dan tampilkan **Sambungkan kembali**. Minta token baru lewat tindakan pengguna. Verifikasi ulang identitas sebelum memulihkan data.
7. Bedakan **Keluar dari perangkat** dari **Cabut akses Google**. Keluar membersihkan sesi dan cache sensitif. Cabut akses memerlukan aksi terpisah, konfirmasi dan penjelasan dampak termasuk pada klien proyek Google yang sama. Jangan mencabut izin otomatis saat ganti akun.

## Pembatasan akses

- Izinkan hanya endpoint metadata dan media yang diperlukan. Bangun URL dari ID tervalidasi. Jangan menerima URL target bebas dari nama file, caption atau sidecar.
- Cek `trashed`, tipe file, hubungan root dan `capabilities.canDownload` sebelum membaca isi. Jika hasil tidak pasti, jangan membuka byte privat.
- Ikuti [indeks](08-INDEKS.md) saat akses dicabut. Berkas yang tidak bisa dijangkau tidak boleh muncul dari cache seolah masih tersedia.
- Untuk pop-up terblokir atau kegagalan di PWA standalone, tampilkan instruksi membuka origin yang sama di browser lalu menyambung di sana. Jangan memindahkan kredensial melalui query atau clipboard. Catat jika standalone belum lolos.
- Uji gantian antara tab browser dan PWA terpasang. Jangan mengasumsikan penyimpanan, akun atau sesi keduanya dibagi.

## Pengecualian aplikasi Android

Atas permintaan pemilik (26 Desember 2026), APK menampilkan indeks akun terakhir sebelum verifikasi selesai dan menyimpan pratinjau serta awal video di cache privat aplikasi. Verifikasi berjalan segera setelahnya. Keluar atau ganti akun menghapus cache. Versi web tetap mengikuti aturan awal.
