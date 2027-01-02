# 08 · Pemindaian, perubahan dan file lama

## Pemeriksaan sumber

Proses hanya My Drive dan file yang dipilih atau berada di bawah root terkonfirmasi. Gunakan ID folder sebagai batas. Mulai dengan satu akun aktif. Abaikan shortcut secara default agar traversal tidak keluar dari sumber. Jangan mengandalkan nama folder atau urutan hasil API.

Contoh request relatif ke `https://www.googleapis.com/drive/v3`. Gunakan `URLSearchParams` dan validasi ID. Jangan menyalin token ke teks contoh.

```http
GET /changes/startPageToken?fields=startPageToken
GET /files?q=%27ROOT_ID%27%20in%20parents%20and%20trashed%3Dfalse&spaces=drive&pageSize=100&fields=nextPageToken,incompleteSearch,files(id,name,mimeType,parents,createdTime,modifiedTime,version,size,trashed,capabilities(canDownload),imageMediaMetadata(width,height),videoMediaMetadata(width,height,durationMillis))
GET /changes?pageToken=CURSOR&spaces=drive&includeRemoved=true&fields=nextPageToken,newStartPageToken,changes(fileId,removed,file(id,name,parents,mimeType,size,trashed,modifiedTime,createdTime,version,capabilities(canDownload)))
```

Minta field tambahan seperti `webViewLink` ketika benar-benar dibutuhkan. Bedakan data yang tidak dikembalikan karena field mask dari data kosong. Perubahan sebagian tidak boleh menghilangkan dimensi, durasi atau relasi yang sudah ada tanpa rekonsiliasi.

## Bootstrap tanpa kehilangan perubahan

1. Kunci satu pekerjaan per akun dan konfigurasi sumber. Pakai Web Locks jika tersedia atau lease lokal berwaktu di IndexedDB. Batalkan bila `epoch` berubah.
2. Ambil `startPageToken` **sebelum** scan awal. Simpan bersama generation dan fingerprint sumber. Untuk file individual, panggil `files.get` sesuai daftar pilihan.
3. Telusuri folder dengan antrean breadth-first, `visited`, batas dua request metadata serentak dan paginasi sampai `nextPageToken` tidak ada. Halaman kosong yang masih punya token harus diteruskan. Jangan mengunduh semua media.
4. Normalisasi upsert per halaman dengan transaksi yang juga menyimpan antrean tersisa. Jika aplikasi berhenti, lanjutkan dari checkpoint. Token halaman daftar yang ditolak memulai ulang daftar folder itu secara idempoten.
5. Simpan relasi parent dan potongan indeks untuk hasil progresif. Jika `incompleteSearch` benar, koneksi gagal atau akses setengah, pertahankan indeks lama yang masih sah. Jangan menganggap file yang belum terlihat telah dihapus. Tandai cakupan belum lengkap.
6. Setelah scan awal lengkap, proses `changes.list` dari token awal. Simpan perubahan dan cursor sambungan secara atomik. Gunakan `nextPageToken` selama ada. Pada halaman final, simpan `newStartPageToken` sebagai titik perubahan berikutnya.
7. Rekonsiliasi aset yang tak ditemukan hanya setelah seluruh sumber terkait terbukti lengkap. Bersihkan snapshot usang secara lokal. Hindari penghapusan di Drive. Simpan waktu sukses hanya setelah pemrosesan final.

## Perubahan berikutnya

- Setelah v0.13.1, periksa Drive segera saat sesi siap, termasuk jika indeks sudah tersimpan. Android dapat menampilkan indeks privat selama pemeriksaan identitas. Cocokkan akun aktif sebelum membaca perubahan. Bila verifikasi terganggu karena jaringan, ulangi otomatis. Kunci sesi bila akun berbeda atau izin dicabut.
- Saat aplikasi terlihat dan online, jadwalkan pemeriksaan 30 detik setelah pemeriksaan terakhir selesai, termasuk saat Hemat data aktif dan saat folder belum ditemukan. Saat aplikasi tersembunyi atau offline, hentikan penjadwalan dan batalkan permintaan otomatis yang berjalan. Pertahankan checkpoint yang sudah selesai ditulis. Saat aplikasi kembali terlihat atau online, periksa segera. Waktu kemunculan unggahan juga bergantung pada izin, catatan perubahan Drive, jaringan dan penyusunan indeks.
- Semua menu memakai antrean pemeriksaan yang sama. **Muat ulang**, tarik dari atas dan **Sinkronkan** menunggu pemeriksaan yang sedang berjalan lalu meminta perubahan terbaru. Setelah kegagalan berulang, jeda bertambah dari 30 detik sampai 5 menit. Bila hanya sebagian file yang bisa dibaca, pertahankan pemeriksaan perubahan tiap 30 detik dan coba pemindaian penuh lagi setelah 5 menit. Pulihkan penanda perubahan yang ditolak, hilang atau berulang lewat pemindaian ulang otomatis yang dibatasi.
- Gunakan kembali peta file dalam memori milik sesi hanya bila sumber dan cursor sesuai checkpoint lengkap tanpa pemindaian tertunda. Saat tidak ada perubahan relevan, hindari membaca seluruh indeks dan menggambar ulang daftar. Terapkan perubahan pada salinan peta sebelum mengganti data yang dipakai pemutar.
- Perbarui daftar saat file ditambah, diubah atau dihapus, termasuk perubahan Story dan slide album. Dalam urutan acak, Jelajah menaruh tambahan di atas. Beranda menjaga urutan yang sedang dibaca dan mengumpulkan ID postingan baru di tombol **postingan baru**. Ketukan atau **Muat ulang** di Beranda mendahulukan ID tersebut meski tanggal file lama. Menu Video menyisipkan klip baru setelah klip yang sedang ditonton. Perubahan pada file lain tetap mempertahankan aliran media aktif.
- `changes.list` tidak otomatis terbatas pada root. Jika perubahan berada di luar sumber, buang tanpa mempersist metadata. Periksa parent chain dengan batas kedalaman dan deteksi siklus saat ada keraguan.
- Folder masuk memicu scan subtree. Folder keluar, dipindahkan, dihapus atau kehilangan izin memicu evaluasi seluruh turunannya. Jangan mempertahankan thumbnail di hasil aktif setelah izin hilang. Periksa rujukan root lain sebelum menghapus indeks lokal.
- Jika file berubah nama, pertahankan identitas file dan progresnya. Jika konten file diganti, validasi revisi dan durasi sebelum menggunakan posisi lama. Saat sidecar tiba belakangan, rekonsiliasi hanya item yang terdampak.
- Tolak perubahan usang berdasarkan versi file yang diolah secara numerik dengan aman. Jangan menerima hasil terlambat dari sesi yang berbeda. Jangan mengurutkan token halaman secara leksikografis.
- Jika cursor tidak dapat digunakan atau konfigurasi sumber berubah, lakukan bootstrap ulang tanpa menghapus preferensi. Jika proses sinkron lokal rusak, tawarkan **Bangun ulang indeks** dengan keterangan bahwa Drive tetap utuh.

## Parser nama lama

Konvensinya adalah `{plat}_{type}_{handle}_{hari}_{dd-MM-yyyy}[_{slide}][_{caption}][_{nomor salinan}].{ext}`. Caption ditambahkan RaKeepsake v0.3.16: tanpa garis bawah dan tautan, paling panjang 55 karakter atau 110 byte. Album dari hari yang sama dipisahkan berdasarkan caption, lalu nomor slide yang berulang. Buktikan kembali terhadap sampel asli sebelum memperluas pola. Tafsirkan dari kanan agar underscore di username tetap utuh.

```text
tt_post_nara_kota_sabtu_12-12-2026.mp4
tw_post_bima_sabtu_12-12-2026.jpg
ig_story_nara.kota_jumat_11-12-2026.jpg
sr_live_nara_kota_kamis_10-12-2026.mp4
ig_post_nara.kota_sabtu_12-12-2026_02_Kenangan sore.jpg
yt_post_Nama Kanal_sabtu_12-12-2026_Judul Konser.mp4
```

- Pisahkan ekstensi terakhir. Kenali platform `tt`, `tw`, `ig`, `sr`, `idn` dan `yt`. Pemetaan awal tipe `post`, `story`, `reel` dan `live`. Simpan versi asli untuk audit lokal.
- YouTube memakai pola khusus `yt_post_{kanal}_{hari}_{dd-mm-yyyy}_{judul}.mp4`. Kanal dan judul boleh mengandung spasi dan garis bawah. Pertahankan angka di judul, termasuk jika seluruh judul berupa angka. Satu video menjadi satu postingan.
- Awalan `yt_post_` di awal nama kreator YouTube dibuang, termasuk bila berulang atau terbawa dari metadata pendamping. Misalnya `yt_post_yt_post_usrname_sabtu_12-12-2026_Konser.mp4` masuk kanal `usrname`. Pertahankan teks serupa di tengah nama, di judul dan di akun platform lain.
- Indeks versi 10 memperbaiki nama kanal yang masih berawalan `yt_post_` dari indeks 8 dan 9 saat membuka arsip tersimpan. Jika metadata lokal lengkap dan sumbernya cocok, perbaikan berjalan sebelum tampilan pertama tanpa menunggu jaringan. ID kanal lama dipakai lagi bila kanal dengan nama bersih belum ada di sumber itu. ID postingan tunggal tetap mengikuti ID file Drive.
- Indeks versi 11 mengenali foto `yt_avatar_{nama kanal}.jpg` (atau PNG, WebP, AVIF, HEIC, GIF) dari folder sumber yang sama. Ini cadangan bila foto publik tidak tersedia. Di Android, foto publik memakai halaman kanal resmi. Jika handle dibentuk dengan menghapus pemisah dari nama arsip, judul kanal publik harus cocok. Pengambilan mengikuti pengaturan **Foto profil dari media sosial** dan **Hemat data**.
- Versi tipe media 2 memindai ulang folder sumber satu kali agar MKV yang sebelumnya terlewat masuk indeks. MIME Matroska dan MIME generik `application/octet-stream` diterima untuk nama yang berakhiran `.mkv`. ID postingan lama tetap mengikuti rute yang sudah disimpan.
- Validasi tanggal termasuk tahun kabisat, nama hari Indonesia dan handle nonkosong. Pisahkan hari serta tanggal terakhir lebih dulu. Handle dapat berisi titik atau underscore. Jangan potong ekstensi di tengah handle.
- Utamakan metadata tepercaya. Nama yang tidak konsisten diberi keyakinan rendah, gunakan waktu Drive dengan label jelas atau masukkan ke **Tinjau file**. Jangan menebak nomor slide dari digit username, akhiran `(1)` atau kedua file yang berdekatan. Sejak v0.9.0, atas permintaan pemilik, file berakhiran `(1)` tampil sebagai postingan sendiri kecuali nama asal dan ukurannya sama, dan file di luar pola memakai kanal dari nama filenya tanpa pencarian ke media sosial. Sejak v0.12.1, nama bawaan unduhan Telegram masuk satu kanal `Telegram`, dan file yang masuk selama pemindaian penuh disusulkan dari catatan perubahan. Pohon hanya dibaca ulang bila ada folder baru, pindah atau hilang.
- Tanpa bukti jenis konten, foto bisa masuk sebagai gambar dan video masuk kategori video umum. Bedakan klip pendek dari live menggunakan metadata. Durasi tidak cukup untuk menyebut suatu file live.

## Gangguan jaringan

| Gejala | Respons |
|---|---|
| 401 | Tahan antrean, minta otorisasi lewat aksi pengguna. |
| 403 izin kurang | Jangan retry terus. Tandai keterbatasan, sarankan pemilihan ulang dan verifikasi akun. |
| 403 rate limit atau 429 | Hormati Retry-After bila ada. Exponential backoff dengan jitter, maksimal 4 percobaan ulang. |
| 404 | Periksa sumber dan hak akses. Jangan langsung menyimpulkan file terhapus. |
| 5xx atau timeout | Batasi retry, simpan checkpoint dan tawarkan coba lagi. |
| Token halaman ditolak | Mulai ulang segmen yang perlu dibaca. Hindari loop dengan batas percobaan. |
| Data korup | Isolasi berkas bermasalah dan teruskan item valid. Tampilkan hitungan yang bisa ditinjau. |
