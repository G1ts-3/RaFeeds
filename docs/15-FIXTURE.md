# 15 · Data demo dan kasus tepi

Semua identitas berikut fiktif. Jangan membuka profil sosial, mengambil foto kreator asli atau membuat permintaan ke Drive saat demo. Buat aset lokal sendiri menggunakan komposisi grafis orisinal atau media berizin yang tersedia. Sertakan catatan asal aset dalam repo implementasi.

## Korpus dasar

Jam uji dibekukan sesuai nilai `now` di bawah dan tampilan menggunakan Asia/Jakarta. Format ringkas ini adalah seed pengujian. Gunakan mapper ke tipe domain. Untuk menguji format impor sebenarnya, pakai contoh JSON pada [kontrak APK](09-RAKEEPSAKE.md).

```json
{
  "now": "2026-12-13T01:00:00Z",
  "columns": ["key","platform","handle","kind","savedAt","assetIds","caption"],
  "rows": [
    ["A","instagram","nara.kota","post","2026-12-12T11:15:00Z",["demo_ig_1","demo_ig_2","demo_ig_3","demo_ig_4"],"Kereta terakhir sebelum hujan."],
    ["B","x","bima","post","2026-12-12T10:30:00Z",["demo_x_1"],"Ada yang sempat lihat langit sore tadi?"],
    ["C","tiktok","nara.clip","short","2026-12-11T12:00:00Z",["demo_tt_1"],"Lampu mulai menyala."],
    ["D","instagram","nara.kota","story","2026-12-11T09:15:00Z",["demo_story_1"],""],
    ["E","instagram","bima.foto","story","2026-12-11T08:25:00Z",["demo_story_2"],"Menunggu kereta."],
    ["F","tiktok","nara_kota","short","2026-12-10T15:00:00Z",["demo_tt_2"],"Menjelang malam."],
    ["G","showroom","sora_studio","live","2026-12-10T12:00:00Z",["demo_live_1"],"Sore di studio"],
    ["H","instagram","nara.kota","short","2026-12-09T12:00:00Z",["demo_ig_5"],"Tiga detik sebelum lampu hijau."]
  ]
}
```

### Hasil yang harus konsisten

- Delapan postingan logis, sebelas file media, enam kanal terpisah sebelum konfirmasi. Urutan Beranda non-Story adalah A, B, C, F, G, H. Deret Story berisi D dan E. Video vertikal berisi C, F, H. Live berisi G.
- Kanal Instagram `nara.kota` memakai nama Nara Kota. Kanal X `bima` memakai nama Bima. Setelah pengguna menghubungkan `instagram/nara.kota` dengan `tiktok/nara.clip`, profil gabungan mempunyai empat arsip A, C, D dan H termasuk Story. `tiktok/nara_kota` milik orang lain dan tetap terpisah. Bima X dan akun IG `bima.foto` tidak digabung otomatis.
- Album A memiliki empat slide yang terurut. Membuka slide ketiga dari profil lalu kembali tidak menciptakan post tambahan. Simpan A dan favoritkan B untuk menguji perbedaan tab.
- Saat demo pertama kali dibuka, riwayat kosong. Siapkan preset pengujian lanjut yang menyimpan posisi `728000` ms pada G hanya jika durasi aset uji memadai. Untuk video demo yang pendek, pakai posisi 12 detik dan format waktu sesuai durasi nyata. Jangan memalsukan angka di kontrol.

### Arah aset lokal

| ID | Materi dan rasio |
|---|---|
| A | Empat foto atau ilustrasi suasana kereta dengan komposisi berbeda. Pertama persegi, berikutnya 4:5, 3:2 dan 1:1. |
| B | Satu foto atau ilustrasi langit kota 16:9. |
| C, F, H | Tiga klip vertikal lokal 9:16 berdurasi 6–15 detik dengan aksi yang jelas dan poster berbeda. |
| D, E | Dua Story 9:16, satu statis dan satu video pendek. |
| G | Video lokal 16:9 setidaknya 40 detik untuk tes progres. Uji rekaman besar secara terpisah. |

Gunakan gambar yang konsisten secara visual, misalnya suasana kota menjelang malam, stasiun, cahaya jendela dan langit sesudah hujan. Bila tanpa stok, buat ilustrasi dan video pendek orisinal lokal menggunakan alat yang tersedia. Jika encoder diperlukan, buat aset sekali dalam skrip development. Jangan kirim encoder ke bundle browser. Gunakan video yang benar-benar bisa diputar, tanpa lagu berhak cipta, URL eksternal, placeholder kosong atau tombol play palsu.

## Variasi parser dan keamanan

| Input | Hasil yang diharapkan |
|---|---|
| `tt_post_nara_kota_sabtu_12-12-2026.mp4` | Handle `nara_kota` utuh, platform TikTok, tanggal kalender 12 Des. |
| `ig_story_nara.kota_jumat_11-12-2026.jpg` | Handle bertitik dan tipe Story dipertahankan. |
| `tw_post_bima_kamis_29-02-2024.jpg` | Tahun kabisat valid. |
| `ig_post_nara_sabtu_29-02-2025.jpg` | Tanggal tidak sah, masuk tinjauan. |
| `tt_post_nara_minggu_12-12-2026.mp4` | Hari bertentangan dengan tanggal. Jangan simpulkan presisi waktu. |
| `ig_post_nara_sabtu_12-12-2026 (1).jpg` | Nama ambigu, jangan anggap slide 1. |
| `IMG_0051.JPG` | Tidak diketahui, tidak digabung ke akun tertentu. |
| Dua ID Drive berbeda dengan nama sama | Dua aset terpisah sampai ada bukti hubungan. |
| Caption berisi markup HTML | Teks biasa, tanpa eksekusi. |
| Sidecar yang menunjuk file dari ruang lain | Tolak relasi sebelum fetch media. |

## Generator beban

Buat seed 50.000 row metadata dengan ID `sim-00000` sampai `sim-49999`. Untuk bilangan `i` mulai 0, pilih satu dari 200 kanal berdasarkan `i % 200`, dan satu dari lima platform berdasarkan kanal. Pakai timestamp dasar dikurangi `floor(i / 4)` detik agar empat item memiliki waktu sama. Setiap file menjadi satu post unik. Pakai sejumlah kecil aset lokal berulang agar tes tidak menghasilkan 50.000 file. Gunakan sumber terpisah dari demo delapan post.

Dengan halaman 18 item, jumlah halaman penuh 2.777 dan halaman terakhir 14 item. Verifikasi 50.000 ID unik setelah traversal stabil. Tambahkan satu perubahan, satu duplikat dan satu item hilang saat sync untuk menguji rekonsiliasi terpisah.

## Simulator jaringan

Simulasikan halaman satu berisi dua file dan nextPageToken, halaman dua kosong tetapi masih punya token, halaman tiga berisi satu file. Perubahan berikutnya memperbarui satu nama, menghapus akses satu file dan menciptakan satu file baru. Hasil akhir tiga file aktif. Putuskan sebelum penyimpanan cursor lalu ulangi. Hasil harus tetap sama. Simulasikan latensi A selesai setelah pengguna masuk ke akun B.
