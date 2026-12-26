# 04 · Acuan komposisi visual

Pakai [fixture](15-FIXTURE.md) saat menilai tampilan. Data ini fiktif. Ukuran berikut memperlihatkan prioritas dan proporsi pada teks normal. Jangan mengunci koordinat bila pengguna memperbesar huruf.

## Beranda · 390 × 844

| Urutan atas ke bawah | Yang harus terlihat |
|---|---|
| Header 52 px | Wordmark kiri. Ikon sinkron dan avatar akun di kanan. Titik status kecil hanya saat dibutuhkan. |
| Story sekitar 92 px | Avatar Nara dan Bima serta label satu baris. Ring putus untuk grup selesai. Bila data cukup, sebagian avatar berikutnya mengisyaratkan scroll horizontal. |
| Kepala postingan 58 px | Avatar Nara, nama di atas, `@nara.kota · Instagram · 12 Des` di bawah, menu tiga titik rata kanan. |
| Foto pertama 390 × 390 | Empat frame dari perjalanan kereta. Foto pertama persegi. Overlay kecil `1/4` di pojok atas kanan. |
| Kontrol 48 px | Hati kiri, titik posisi album di tengah, bookmark kanan. Pernyataan “Disimpan” hanya saat state berubah. |
| Caption | “Kereta terakhir sebelum hujan.” Utamakan maksimal tiga baris sebelum **Selengkapnya**. |
| Sambungan | Awal postingan Bima dari X terlihat jika ruang tersedia. |
| Navigasi bawah | Beranda, Jelajah, Video, Koleksi. Tab aktif memakai label tegas dan ikon terisi bila tersedia. |

Jika deret Story kosong, angkat postingan pertama. Di layar sempit pendekkan handle dengan ellipsis setelah mengalokasikan lebar untuk menu. Sediakan nama lengkap di profil. Untuk kartu X, avatar di kiri dan teks sejajar nama di kanan. Letakkan foto landscape di bawah teks tanpa memotong objek. Jarak memisahkan dua postingan, tanpa kotak di sekeliling masing-masing.

## Video · 360 × 800

- Kanvas memakai area tersedia. Klip 9:16 boleh mengisi area selama crop aman. Beri pilihan **Pas di layar**. Default untuk landscape dan rekaman panjang adalah `contain` dengan letterbox gelap.
- Sudut atas menampilkan **Kembali** dan **Video**. Di kanan bawah susun avatar, hati, simpan dan suara dengan area sentuh 48 px. Pastikan kontrol sistem tidak menimpanya.
- Kiri bawah memuat `@nara.clip`, baris “TikTok · 11 Des” dan caption pendek. Sisakan 72 px di sisi kanan. Saat caption diperluas, jeda video dan buka sheet yang bisa ditutup.
- Tepat di atas batas bawah ada scrubber dengan hit area 44 px dan garis visual 3 px. Jangan menangkap gesture swipe ketika pengguna sedang seek.
- Saat buffering, tahan poster dan tampilkan indikator kecil. Jika autoplay diblokir, tampilkan tombol **Putar** besar. Jangan menyebut jaringan gagal sebelum menerima error yang relevan.

## Profil · 390 × 844

Header kembali dan menu. Avatar 76 px di kiri, di sebelahnya “Nara Kota”, jumlah arsip hasil query dan dua kanal terhubung setelah konfirmasi. Di bawahnya, filter tipe yang dapat digulir. Pilihan aktif memakai garis pendek mint. Grid 3 kolom rasio 3:4, badge album atau durasi secukupnya. Gunakan crop hanya pada preview. Ketuk tile untuk melihat media asli. Tanpa bio rekaan dan statistik audiens.

## Desktop · 1440 × 900

Navigasi tetap di kiri. Umpan berada di tengah, tanpa melebar seluruh layar. Bagian kanan menampilkan rekaman terakhir “Sore di studio · lanjut 12:08” hanya jika memang ada progres. Klik membuka pemutar dengan tombol lanjut. Detail foto memakai dialog fokus dengan media dan caption berdampingan jika muat. Video vertikal tetap mengikuti rasio medianya, dengan tombol sebelumnya dan berikutnya di samping.

## Koleksi dan keadaan kosong

Awali dengan satu baris horizontal progres rekaman jika ada. Di bawahnya, filter Favorit, Tersimpan dan Riwayat. Tampilkan grid dengan komposisi profil. Saat Favorit kosong tampilkan “Ketuk hati di postingan yang ingin kamu temukan lagi.” dan **Buka Beranda**. Jangan mengisi bagian kosong dengan data contoh pada akun asli.

## Pengecekan desain

Ambil screenshot demo dari atas halaman dan setelah scroll. Periksa tampilan 320 px, 360 px, 390 px, tablet, desktop serta landscape. Pastikan media terlihat tanpa scroll saat masuk, tab terakhir dapat disentuh, dialog tidak menyentuh notch, dan video tetap bisa dijeda dengan satu tangan. Tinjau dengan tema terang, gelap dan ukuran teks besar.
