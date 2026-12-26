# 02 · Navigasi dan perilaku layar

## Struktur

Navigasi utama punya empat tujuan. **Beranda** untuk timeline, **Jelajah** untuk mencari dan melihat grid, **Video** untuk swipe, **Koleksi** untuk simpanan pribadi. Avatar di header membuka akun dan pengaturan. Logo di Beranda kembali ke atas saat diketuk. Ketuk lagi untuk memeriksa pembaruan. Sediakan tombol eksplisit untuk fungsi yang sama.

| Rute | Isi utama | Jalan keluar |
|---|---|---|
| `/mulai` | Sambungkan Google Drive, coba demo, penjelasan privasi | Beranda setelah memilih sumber atau demo |
| `/` | Tab Terbaru dan Belum dilihat jika tersedia, deret Story, feed | Profil, detail, pencarian atau pemutar |
| `/jelajah` | Pencarian lokal, kreator dan grid media | Kembali ke hasil yang sama |
| `/video` | Klip pendek vertikal dari antrean aktif | Kembali ke asal atau ganti tab |
| `/koleksi` | Lanjut menonton, Favorit, Tersimpan dan Riwayat | Detail atau pemutar |
| `/kreator/:id` | Profil gabungan dan filter kanal | Kembali ke posisi asal |
| `/post/:id` | Satu postingan, carousel atau tampilan teks dan media | Tutup kembali ke asal |
| `/story/:id` | Story dalam grup kreator dan tanggal | Tutup otomatis di akhir grup atau manual |
| `/live/:id` | Rekaman, durasi dan kontrol putar | Simpan posisi lalu kembali |
| `/pengaturan` | Akun, sumber, sinkronisasi, tema, pemutaran, penyimpanan, cara pasang dan privasi | Kembali tanpa kehilangan konteks |
| `/pengaturan/sumber` | Kelola sumber, pemetaan, akses terbatas, tinjau file lama | Terapkan atau batal |
| `/privasi` | Apa yang dibaca, disimpan, cara keluar dan meminta penghapusan lokal | Bisa dibuka tanpa login |

Gunakan ID internal buram di rute. Hindari token, nama akun, judul media privat, URL asal dan file ID Drive di URL. Tautan internal yang dibuka di perangkat lain tetap memerlukan otorisasi. Jika ID lokal belum dikenal, arahkan ke pencarian dengan pesan netral.

## Masuk dan menyambung ulang

1. Pada instalasi baru, tampilkan ikon, satu kalimat “Lihat lagi foto dan video yang kamu simpan di Drive.”, tombol **Sambungkan Drive**, **Coba demo** dan tautan privasi. Jangan minta instalasi sebelum pengguna melihat manfaatnya.
2. Setelah persetujuan, tampilkan identitas akun aktif dan daftar sumber yang tersedia. Pengguna memilih folder yang boleh ditampilkan atau berkas terpilih, lalu mengonfirmasi konteks Kreator. Sumber yang diduga bercampur ditinjau dulu.
3. Tampilkan hasil per kelompok saat pemindaian berjalan. Tulis “Menyusun arsip · 120 file ditemukan”. Jangan menampilkan persentase kalau total belum diketahui.
4. Saat kembali dengan sesi yang masih valid, langsung buka layar terakhir dan cek pembaruan. Jika sesi hilang, tunjukkan **Sambungkan kembali** tanpa membocorkan isi sebelumnya. Setelah identitas benar, kembalikan posisi.
5. Demo memakai banner ringkas “Data contoh” dan tombol **Keluar demo**. Keluar harus menghentikan pemutar dan kembali ke layar netral.

## Beranda dan detail

- Foto atau video tampil dominan. Untuk konten X dengan teks yang tersimpan, letakkan teks di atas media. Untuk foto dan video kreator, caption berada di bawah. Jika teks kosong, hilangkan bloknya.
- Empat foto satu sumber dengan identitas post yang sama tampil sebagai satu album. Geser horizontal, gunakan tombol panah atau pilih nomor slide. Gestur vertikal tetap menggulir feed. Simpan slide aktif per post.
- Ketuk avatar atau nama untuk profil. Ketuk media untuk detail. Ketuk hati untuk Favorit, bookmark untuk Tersimpan. Keduanya independen. Tekan dua kali pada media boleh menambah favorit tanpa membatalkan favorit yang sudah ada.
- Menu lainnya menyediakan informasi, filter kanal dan **Buka di Drive** bila link resmi tersedia. Untuk fitur belum tersedia, hilangkan kontrol. Jangan sediakan tombol hapus media.
- Ketika ada unggahan baru, tampilkan tombol “3 postingan baru” di atas daftar. Jangan menggeser konten yang sedang dibaca. Saat tombol diketuk, masukkan hasil baru dan pindah ke atas.

## Story dan video

Story menampilkan arsip tanpa batas 24 jam. Deret awal mengutamakan grup dengan item belum dilihat. Tampilkan tanggal agar pengguna tahu kontennya lama. Sentuh kiri atau kanan untuk berpindah, tahan untuk jeda, sediakan tombol alternatif dan tutup. Foto maju setelah 6 detik kecuali dijeda. Video maju saat selesai. Hentikan timer saat tab tidak aktif.

Di Video, swipe ke atas menuju klip berikutnya dan ke bawah untuk kembali. Ketuk video untuk jeda atau lanjut, gunakan ikon suara khusus. Gunakan snap vertikal dan tombol panah keyboard. Hanya klip aktif yang boleh menghasilkan suara. Tombol **Acak** di P1 memakai urutan stabil sepanjang sesi. Rekaman panjang masuk Live Replay dan terbuka lewat profil, Beranda, atau Koleksi.

## Profil, Jelajah dan Koleksi

- Profil memuat avatar, nama, kanal terhubung dan hitungan arsip yang benar-benar tersedia. Gunakan filter **Semua / Foto / Video / Story / Live**. Pilih kanal terpisah untuk X, IG, TikTok, SHOWROOM atau IDN. Sembunyikan filter tanpa hasil, kecuali saat sedang aktif. Sediakan grid dan daftar.
- Aksi **Hubungkan kanal** memperlihatkan dua akun dan contoh medianya. Minta konfirmasi penggabungan. Tampilkan **Pisahkan kanal** untuk membatalkan tanpa memindah file.
- Jelajah mencari nama, handle, caption yang tersedia dan tanggal. Pencocokan lokal tidak peka kapital. Filter berdasarkan sumber, platform, rentang tanggal dan tipe. Batalkan hasil lama saat kata berubah. **Reset filter** mengembalikan grid.
- Koleksi menampilkan **Lanjut menonton** di atas, lalu Favorit, Tersimpan dan Riwayat. **Hapus riwayat perangkat ini** meminta konfirmasi dan menyebutkan bahwa file tetap ada. Aksi batal harus benar-benar memulihkan keadaan sebelumnya.

## State wajib

| Kondisi | Teks yang disarankan | Aksi |
|---|---|---|
| Belum ada sumber | Pilih arsip yang mau kamu lihat. | Pilih sumber |
| Akses terbatas | Beberapa file belum bisa dibaca dengan izin sekarang. | Tinjau akses |
| Sumber terbukti kosong | Belum ada foto atau video di sini. | Periksa lagi |
| Hasil pencarian kosong | Belum ada yang cocok. | Reset filter |
| Sambungan putus | Kamu sedang offline. | Coba lagi |
| Sesi habis | Sambungkan lagi untuk melanjutkan. | Sambungkan kembali |
| Media pindah atau tidak bisa diakses | File ini sudah tidak tersedia di sumber aktif. | Sinkronkan |
| Format gagal | Format ini belum bisa diputar di perangkatmu. | Buka di Drive jika ada |
| Cache penuh | Ruang penyimpanan hampir penuh. | Kelola penyimpanan |

Pada navigasi balik pulihkan `postKey`, offset relatif ke kartu dan indeks album. Jika item hilang, pilih tetangga terdekat. Escape dan Back menutup lapisan paling atas lebih dulu. Kembalikan fokus ke tombol pemicu.
