# 01 · Produk dan batas kerja

## Masalah yang diselesaikan

Git sudah punya RaKeepsake untuk menyimpan media otomatis. Ketika file lokal sudah dibersihkan, membuka folder Drive satu per satu menyulitkan penelusuran berdasarkan kreator dan waktu. RaFeeds menampilkan arsip itu sebagai kumpulan postingan pribadi.

**Skenario utama.** Semalam RaKeepsake menyimpan empat foto dari satu postingan, dua video pendek dan sebuah rekaman live. Pagi ini Git membuka Beranda. Empat foto tampil sebagai satu album jika relasinya terbukti. Ketuk nama kreator untuk menemukan rekaman lama atau masuk Video untuk menonton dua klip. Setelah keluar, posisi menonton tersimpan di perangkat itu.

## Pilihan produk

| Hal | Keputusan awal |
|---|---|
| Distribusi | Situs HTTPS responsif, bisa dipasang sebagai PWA. APK RaKeepsake terus menjalankan unduhan. |
| Pengguna | Pemilik arsip pribadi dengan sebuah akun Drive aktif pada satu waktu. |
| File sumber | Foto dan video yang diizinkan serta metadata pendamping. Fokus My Drive. |
| Penemuan | Urutan terbaru berdasarkan waktu tersimpan, profil, pencarian, filter atau acak. |
| Interaksi | Favorit, simpan ke koleksi, tandai dilihat dan lanjut menonton. Semuanya bersifat pribadi. |
| Bahasa dan waktu | Bahasa Indonesia, waktu lokal perangkat, format `id-ID`, tanggal sumber tanpa zona tetap tanggal kalender. |
| Keadaan awal | Tema mengikuti sistem, suara video pendek mati, hemat data bisa diaktifkan. |
| Branding | Nama aplikasi ini RaFeeds. Aplikasi dan APK bisa berubah tampilan secara terpisah. |

## Prioritas

| Prioritas | Ruang lingkup | Syarat yang bisa dilihat |
|---|---|---|
| P0 · MVP | Demo, otorisasi Google, pilih sumber, indeks awal dan perubahan | Arsip sah masuk tanpa impor ulang manual setiap membuka app selama izin masih aktif. |
| P0 · MVP | Beranda, Album, Story arsip, Video vertikal, Profil, Jelajah, Koleksi dan Live Replay | File yang sama bisa dijangkau dari beberapa layar, progres dan favorit tetap sama. |
| P0 · MVP | Tema, hemat data, instalasi, penanganan error, data lokal terpisah | App tetap punya layar bermakna saat offline, sesi habis atau data kosong. |
| P0 · MVP | Gabung kanal manual, batalkan penggabungan dan isolasi koleksi sensitif | Handle mirip tidak otomatis menjadi orang yang sama. Sumber yang belum dipetakan harus ditinjau. |
| P1 | Belum dilihat, acak terurut, kenangan, beberapa koleksi bernama, unduh offline terpilih | Tidak menghabiskan kuota tanpa aksi pengguna. |
| P1 | Sinkron preferensi lintas perangkat, beberapa akun Drive, Ruang Oshi yang diaktifkan sendiri | Konflik dan pergantian akun dapat diuji tanpa membuka data lain. |
| P2 | Shared drives, beberapa akun dalam satu feed pilihan, paket toko aplikasi | Lakukan bila manfaatnya sudah jelas dan integrasi dasar stabil. |

## Batas produk

- Tidak ada posting publik, pesan, komentar, pengikut, like publik, angka view palsu, iklan atau rekomendasi dari luar arsip.
- Pengguna tetap dapat menonton lewat browser. Instalasi PWA tidak mencakup distribusi App Store atau Play Store.
- Viewer tidak mengambil ulang konten sosial. Tidak perlu memasukkan kata sandi, session ID sosial atau cookie APK.
- Aksi favorit atau penghapusan dari koleksi hanya mengubah catatan viewer. Status sumber hilang dibedakan dari menghapus koleksi.
- Jangan mengarang caption, avatar, tanggal asli, kecocokan akun atau urutan album. Jika metadata terbatas, tampilkan informasi yang dapat dibuktikan.
- Tidak perlu menjanjikan akses offline ke seluruh video, sinkronisasi saat aplikasi tertutup atau login yang selalu aktif.

## Nilai keberhasilan

Dari Beranda, satu ketukan membuka profil atau pemutar. Ketika kembali, posisi, filter dan slide album tetap ada. Selama sesi yang valid, media baru yang bisa diakses muncul melalui sinkronisasi tanpa membuka folder Drive. Bila gagal, pengguna bisa melihat penyebabnya dan memilih langkah selanjutnya.
