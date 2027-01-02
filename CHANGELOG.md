# Catatan perubahan

## v0.15.0

### YouTube & MKV di Android
- Dukungan video YouTube dari folder `RaKeepsake` di Drive: tampil di Beranda, pencarian, profil kanal, serta **Jelajah → Filter → Platform → YouTube** dengan grid 16:9 untuk hasil YouTube lanskap.
- Pemutaran file `.mp4` besar (termasuk di atas 2 GB) secara bertahap dan lanjut menonton dari **Koleksi**, plus perbaikan pengelompokan nama kanal serta foto profil kanal YouTube otomatis di aplikasi Android.
- Pemutaran video `.mkv` di Android langsung dari layar video geser RaFeeds dengan satu ketukan, pratinjau bergerak saat kartu ditahan, dan ketuk dua kali kanan/kiri untuk melompat ±5 detik.

### Tampilan & Kenyamanan
- Panel **Filter Jelajah** mengambang bergaya iOS, serta tata letak tombol aksi di sisi kanan pemutar untuk semua platform dan navbar yang otomatis menutup saat menggulir di `/lihat/:id`.
- Kartu pratinjau tekan-tahan (`.peek`) kini menyesuaikan tinggi layar HP tanpa memaksa gulir, dan angka durasi di pojok video autoplay pada Beranda maupun Pratinjau menghitung mundur waktu tersisa saat video diputar.

### Diperbaiki
- Menghilangkan tepi hijau yang menempel pada kolom tanggal/pilihan di **Filter Jelajah** setelah memilih nilai, membatalkan picker, atau mengetuk di luar kontrol filter (navigasi keyboard `Tab` tetap menampilkan indikator fokus).
- Merapikan transisi perpindahan menu agar header tetap di tempat, tanpa kilatan kosong di tab Video.

## v0.14.0

### Tampilan & Merek Baru
- Pembaruan logo resmi RaFeeds dengan simbol huruf **a** berekor bookmark serta wordmark **rafeeds.** bertitik mint pada header, sidebar, halaman awal, favicon, PWA, dan ikon aplikasi Android.
- Animasi pembuka logo saat aplikasi pertama kali dibuka (tiga baris feed bergerak di dalam simbol sebelum beralih mulus ke wordmark), lengkap dengan dukungan tema terang/gelap dan `prefers-reduced-motion`.

## v0.13.2

### Sinkronisasi Google Drive
- RaFeeds langsung memeriksa unggahan baru saat dibuka, kembali ke layar, atau tersambung lagi ke internet. Selama aplikasi terlihat dan online, pemeriksaan berjalan setiap 30 detik, termasuk dalam mode Hemat data. Pemeriksaan otomatis berhenti saat aplikasi masuk latar belakang.
- Ketuk **Muat ulang** di Beranda, Jelajah, Video, atau Koleksi untuk langsung memeriksa Drive. Kamu juga bisa menarik ke bawah dari atas halaman atau dari video pertama.
- Muat ulang Beranda untuk melihat unggahan terbaru di atas. Saat kamu menonton di menu Video, klip baru masuk setelah video yang sedang diputar.

### Diperbaiki
- Jika unggahan masuk saat Drive masih merespons, ketukan **Muat ulang** akan memeriksa lagi setelah permintaan pertama selesai.
- RaFeeds bisa memulihkan penanda perubahan yang rusak secara otomatis. Bila sebagian file belum bisa dibaca, unggahan lain tetap diperiksa tanpa perlu membangun ulang indeks lewat Pengaturan.

## v0.13.1

### Diubah
- Saat mengunduh album, pilih **Slide ini** atau **Semua slide** di dialog yang melayang di tengah layar. Ketuk nomor slide untuk memilih foto atau video lain. Pilihan ini juga muncul saat kamu menahan postingan untuk melihat pratinjau.
- Saat RaFeeds terbuka dan online, perubahan Drive diperiksa setiap 15 detik atau 60 detik dalam mode Hemat data. RaFeeds juga memeriksa kembali saat aplikasi dibuka lagi atau koneksi pulih.

### Diperbaiki
- Unggahan baru muncul di Jelajah tanpa memuat ulang. Tombol **postingan baru** di Beranda menghitung unggahan yang masuk berturut-turut dan menampilkan postingan yang tepat, termasuk file bertanggal lama.
- Sinkronisasi file lain tidak lagi memulai ulang video yang sedang ditonton. Lompatan waktu pada rekaman TS dan FLV lebih stabil saat jaringan terganggu.
- Unduhan yang terputus dapat dilanjutkan dari bagian terakhir yang berhasil ditulis. Di Android 8 dan 9, file dengan nama sama tetapi ukuran berbeda mendapat nomor agar file lama tetap aman.

## v0.13.0

### Ditambahkan
- Tombol **Unduh** di samping Simpan menyimpan foto, video, atau audio asli ke HP. Foto dan video masuk ke Galeri, album **RaFeeds**. Audio masuk ke folder Musik. Tersedia juga di menu yang muncul saat postingan ditahan.
- Dari album, kamu bisa mengunduh satu media yang sedang dilihat atau semuanya sekaligus. File yang sudah pernah disimpan tidak diunduh dua kali.
- Unduhan besar tetap berjalan saat aplikasi ditinggal, dengan kemajuannya di notifikasi. Ketuk **Unduh** lagi untuk melihat kemajuan atau membatalkan. File 100 MB ke atas ditanyakan dulu.
- Rekaman live `.ts` dan `.flv` bisa ditonton di aplikasi Android, termasuk digeser ke menit mana pun, tanpa mengunduh seluruh file.
- Audio `.m4a` dan `.mp3` bisa diputar. Filter **Audio** tersedia di Jelajah.

### Diubah
- Arsip dibaca ulang sekali setelah pembaruan ini supaya file dengan format baru ikut muncul. Favorit, simpanan, dan riwayat tidak berubah.

## v0.12.1

### Diubah
- File unduhan Telegram, misalnya `-1234567890123456789_121.jpg` atau `2_1234567890123456789.mp4`, masuk satu kanal bernama **Telegram**. Sebelumnya setiap nomor bisa menjadi kanal sendiri.
- Salinan unduhan Telegram berakhiran `(1)` atau `(2)` tampil sekali bila nama asal dan ukurannya sama. File di Drive tidak diubah.

### Diperbaiki
- Unggahan besar ke folder RaKeepsake muncul walau pengunggahan masih berjalan. Sebelumnya pemindaian mengulang dari awal setiap ada file baru, lalu berhenti tanpa memperbarui arsip.
- Perubahan dalam jumlah banyak dibaca dengan permintaan yang lebih sedikit ke Drive.

## v0.12.0

### Ditambahkan
- Postingan di Koleksi dibuka di pemutar gulir. Video langsung berputar, dan geser ke atas melanjutkan ke isi Koleksi berikutnya. **Lanjut menonton** memakai cara yang sama dan mulai dari posisi terakhir.

### Diubah
- Video dan Story tampil utuh, tidak lagi dipotong untuk memenuhi layar. Tombol **Penuhi layar** tersedia di pemutar, dan pilihannya berlaku juga untuk video berikutnya selama pemutar terbuka.
- Favorit, Tersimpan dan Riwayat diurutkan dari yang terakhir ditandai atau dibuka. Tanda dari versi lama belum mencatat waktunya, jadi tampil di bawahnya menurut tanggal arsip.

### Diperbaiki
- Favorit atau simpanan yang dibuat saat arsip sedang diperbarui tidak lagi hilang dari layar atau dari Koleksi.

## v0.11.1

### Diubah
- Video yang diketuk di Beranda dibuka di pemutar gulir sendiri, termasuk Live dan video di dalam album. Geser ke atas untuk video berikutnya sesuai urutan Beranda, tanpa pindah ke menu Video. Tampilan daftar di profil kreator memakai cara yang sama.

### Diperbaiki
- Garis tipis dari halaman sebelah di tepi kiri dan kanan layar tidak muncul lagi.

## v0.11.0

### Ditambahkan
- Ketuk dua kali di sisi kanan video untuk maju 5 detik, di sisi kiri untuk mundur 5 detik. Ketukan berikutnya menambah 5 detik lagi. Berlaku di menu Video, pemutar gulir, Live, dan video layar penuh dari Beranda. Di Story, ketukan tetap untuk pindah Story.
- Tampilan bersih: ikon mata menyembunyikan semua tombol dan keterangan. Tetap aktif saat menggulir ke video berikutnya. Ikon mata yang samar atau tombol kembali HP memunculkannya lagi.

### Diperbaiki
- Beranda tidak lagi hitam setelah kembali dari video. Posisi dan urutan postingannya tetap sama.
- Garis hijau tebal di sekitar kotak pencarian Jelajah dihilangkan.

### Diubah
- Satu ketukan pada video menjeda sekitar seperempat detik kemudian, karena aplikasi menunggu kemungkinan ketukan kedua.

## v0.10.0

### Ditambahkan
- File yang kamu unggah sendiri ke folder RaKeepsake lewat aplikasi atau situs Google Drive bisa ikut tampil. Buka **Pengaturan → Sumber**, lalu ketuk **Izinkan baca unggahan manual**.
- Izin barunya hanya untuk membaca, tetapi mencakup semua file di Drive. RaFeeds tetap hanya menampilkan dan menyimpan isi folder RaKeepsake. Kalau izinnya ditolak, arsip yang sekarang tetap bisa dibuka seperti biasa.

### Diubah
- Sambungan baru meminta izin baca itu sejak awal. Bila tidak disetujui, tersedia pilihan izin terbatas.
- Folder bernama RaKeepsake yang dibagikan orang lain tidak dipakai sebagai sumber.

## v0.9.0

### Ditambahkan
- Postingan di Jelajah langsung dibuka di pemutar gulir. Video berputar sendiri, foto langsung tampil besar, dan geser ke atas melanjutkan ke postingan berikutnya sesuai urutan serta filter yang dipakai.
- File dengan nama di luar pola RaKeepsake tetap tampil. Nama kanalnya diambil dari nama file, tanpa mencari apa pun ke media sosial.

### Diperbaiki
- File yang namanya berakhiran `(1)` sekarang tampil. Sebelumnya semuanya dianggap salinan dan disembunyikan, padahal banyak yang isinya berbeda. Salinan dengan nama dan ukuran yang sama tetap disembunyikan.

### Diketahui
- File yang diunggah sendiri lewat aplikasi atau situs Google Drive belum terbaca, karena izin RaFeeds hanya mencakup file yang diunggah lewat RaKeepsake.

## v0.8.0

### Ditambahkan
- Postingan di profil kreator dibuka di pemutar gulir seperti TikTok. Geser ke atas untuk postingan berikutnya, video dan Live langsung berputar, dan album digeser ke samping.
- Tombol untuk memutar layar menjadi mendatar atau tegak di pemutar video. Setelah pemutar ditutup, layar kembali mengikuti pengaturan HP.

### Diperbaiki
- Pindah menu lebih mulus. Keempat menu tetap siap di latar, jadi halaman sebelah sudah terlihat saat jari menggeser. Posisi gulir tiap menu juga bertahan.
- Bilah menu yang tertutup hanya dibuka saat diketuk. Halaman tidak lagi melompat ke atas.
- Geseran yang dimulai di atas video tidak lagi berhenti di tengah jalan.
- Tombol di pemutar tidak lagi mengabaikan ketukan tepat setelah geseran cepat.

## v0.7.0

### Ditambahkan
- Bilah menu menutup ke kiri menjadi satu ikon halaman saat digulir ke bawah, lalu terbuka lagi saat digulir ke atas atau ikonnya diketuk.
- Header menghilang saat digulir ke bawah dan muncul lagi saat digulir ke atas.

### Diperbaiki
- Story di Beranda hanya punya satu lingkaran untuk tiap profil. Semua story profil itu diputar berurutan di dalamnya.
- Gulir lebih mulus. Aplikasi tidak lagi tersendat saat ada file baru di Drive dan daftar arsip disusun ulang.

## v0.6.1

### Diperbaiki
- Animasi bilah menu tidak lagi mundur lalu melompat saat pindah menu. Lensa bergerak satu arah dari posisi terakhirnya.
- Warna menu langsung mengikuti lensa, dan peralihan warna saat masuk atau keluar dari Video sekarang halus.

## v0.6.0

### Ditambahkan
- Caption dari nama file RaKeepsake v0.3.16 ke atas tampil di postingan, video, story, dan pencarian.
- Beranda bergaya X: dua, tiga, atau empat foto tampil sekaligus dalam grid. Sisanya ditandai `+N`.
- Ketuk foto mana saja di grid untuk membukanya di layar penuh, lalu geser ke foto lain. Ketuk caption untuk membuka postingannya.
- Tahan postingan di Jelajah, halaman kreator, atau Koleksi untuk melihat pratinjau. Video langsung berputar, dan ada tombol Favorit, Simpan, Lihat profil, serta Buka.

### Diperbaiki
- File dengan caption di akhir namanya tidak lagi dilewati. Daftar arsip disusun ulang sekali setelah pembaruan.
- Dua album dari akun dan hari yang sama dipisahkan bila captionnya berbeda.

RaKeepsake memotong caption di nama file sampai sekitar 55 karakter, jadi caption panjang tampil sebagian.

## v0.5.1

### Diperbaiki
- Bagian atas aplikasi tidak lagi tertutup status bar di HP dengan Android 15 ke atas, misalnya Samsung Galaxy A15.

## v0.5.0

### Ditambahkan
- **Pengaturan → Pembaruan aplikasi**: cek rilis terbaru di GitHub, lihat isinya, unduh, dan pasang langsung dari aplikasi.
- Berkas pembaruan diperiksa dulu (SHA-256, nama paket, versi, dan tanda tangan) sebelum pemasang dibuka.

### Diperbaiki
- Pindah menu tidak lagi membekukan layar. Halaman lama dan baru sekarang bergeser bersamaan.
- Koleksi dibuka tanpa membaca seluruh arsip, dan Beranda serta Jelajah langsung berisi saat dibuka lagi.

Pengguna v0.4.0 perlu memasang versi ini secara manual sekali. Pembaruan berikutnya bisa dari dalam aplikasi.

## v0.4.0

Rilis publik pertama RaFeeds untuk Android.

### Ditambahkan
- Aplikasi Android yang membaca folder `RaKeepsake` di Google Drive secara otomatis.
- Beranda: ketuk foto untuk layar penuh, video berputar otomatis saat berada di tengah layar, dan urutan acak setiap dimuat ulang.
- Jelajah dengan urutan Acak, Terbaru, dan Terlama.
- Video vertikal dengan urutan acak dan video berikutnya yang disiapkan lebih dulu.
- Foto profil dari halaman publik X, TikTok, Instagram, dan IDN. Bisa dimatikan di Pengaturan atau diganti dari galeri.
- Bilah menu kaca yang mengikuti jari.

### Diketahui
- Foto profil X dilengkapi bertahap karena X membatasi jumlah permintaan. Akun X yang linimasanya kosong atau privat memakai gambar dari arsip.
- Sebagian file lama tidak tampil bila nama akunnya tidak bisa dikenali dari nama file.
