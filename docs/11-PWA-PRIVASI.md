# 11 · PWA, privasi dan siklus hidup

## Manifest untuk deployment di root

```json
{
  "id": "/",
  "name": "RaFeeds",
  "short_name": "RaFeeds",
  "description": "Jelajahi arsip pribadi dari Google Drive.",
  "lang": "id",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "background_color": "#101315",
  "theme_color": "#101315",
  "icons": [
    { "src": "/icons/app-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/app-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

Buat ikon asli berukuran nyata dan `apple-touch-icon` 180×180, tautkan manifest, atur `viewport-fit=cover` dan theme-color sesuai tema aktif. Gunakan HTTPS di host nyata dan localhost saat pengembangan. Bila memakai subpath, samakan base Vite, router, manifest, worker dan URL ikon. Jangan paksa orientasi.

## Petunjuk di aplikasi

| Lingkungan | Cara pasang |
|---|---|
| Android Chrome | Jika event instalasi tersedia, aktifkan **Pasang RaFeeds** sesudah klik. Bila tidak, arahkan ke menu Chrome dan pilihan instal atau tambah ke layar utama. |
| iPhone dan iPad | Buka di Safari, Bagikan, Tambah ke Layar Utama, aktifkan Buka sebagai App Web jika muncul, lalu Tambah. |
| Desktop | Tawarkan panduan ikon instal di browser yang mendukung. Situs tetap berfungsi tanpa pemasangan. |
| Sudah dipasang | Sembunyikan banner install dalam mode standalone. Tampilkan bantuan di pengaturan. |

Uji instalasi baru dan upgrade. Uji login Google dan playback lagi setelah membuka aplikasi dari ikon. Jangan menjanjikan unduhan APK atau IPA dari tombol pasang.

## Kebijakan cache dan offline

- Precache shell, CSS, ikon dan aset publik versi build. Hindari precache video besar, SDK OAuth, respons akun, isi Drive dan request Range.
- Terapkan fallback navigasi SPA hanya untuk dokumen aplikasi. Jangan merespons URL media, `/api/` atau callback autentikasi dengan HTML. Rute media tanpa worker valid harus ditolak host atau diperlakukan sebagai tidak tersedia.
- Simpan metadata minimal per akun. Cache preview privat persisten hanya jika opsi lokal disetujui, terpisah per akun dan versi serta dibersihkan saat akses berubah. Default memakai memori untuk preview sensitif. Terapkan LRU dan turunkan batas saat ruang kecil. Jangan menghapus favorit dan progres saat membersihkan cache.
- P0 offline menyediakan shell, pesan jaringan, demo yang sudah tersedia dan materi lokal yang diizinkan di sesi aktif. Saat cold start tanpa identitas terverifikasi, tampilkan halaman netral. Tidak ada akses otomatis ke file privat yang belum disimpan.
- P1 menyediakan **Simpan offline** atas pilihan eksplisit untuk berkas terbatas. Tampilkan estimasi byte dan opsi hapus. Tentukan perlindungan lokal dan kedaluwarsa dahulu, terutama pada perangkat bersama. Browser bisa menghapus data. Cache tidak menggantikan backup.
- Saat versi baru siap, tawarkan **Perbarui sekarang** atau **Nanti**. Simpan progres dahulu. Jangan reload otomatis saat video diputar. Uji worker lama dan halaman baru. Bersihkan hanya aset versi lama RaFeeds.

## Sesi dan data pribadi

| Peristiwa | Tindakan wajib |
|---|---|
| Ganti akun | Hentikan audio, kosongkan layar, naikkan epoch, batalkan request, lepaskan URL, tutup daftar lama, bersihkan memori dan verifikasi identitas baru. |
| Sesi habis | Kunci tampilan privat, tahan antrean, sediakan sambung ulang. Jangan mengganti akun diam-diam. |
| Keluar | Jelaskan konsekuensi hilangnya preferensi lokal dan beri opsi batal. Setelah konfirmasi hapus sesi, lease, cache privat, indeks serta data lokal akun ini. Bila ada ekspor preferensi, tawarkan sebelum tindakan. |
| Hilang izin sumber | Sembunyikan item, buang cache terkait, bersihkan pencarian dan evaluasi rujukan lain. |
| Tab kedua | Broadcast perubahan sesi tanpa token. Tutup pemutar dan batalkan respons terlambat dari tab lama. |
| Kembali dari bfcache | Periksa identitas pada `pageshow` sebelum menampilkan arsip. Hindari kilatan media akun lama. |

Ruang Kreator menjadi konteks awal. Ruang Oshi untuk JKT48 hanya diaktifkan lewat pilihan lokal di pengaturan P1. Pisahkan data, pencarian, thumbnail, notifikasi, hitungan, riwayat dan antrean. Di P0 jangan memasukkan sumber Oshi atau sumber campuran yang belum dipetakan. Jangan mengelompokkan berdasarkan tebakan nama. Menyembunyikan menu tidak mengenkripsi data.

## Keamanan browser

- Render caption sebagai teks. Hindari `dangerouslySetInnerHTML`. Untuk link Drive resmi gunakan HTTPS, host yang diizinkan dan `noopener noreferrer` untuk tab baru.
- Tolak HTML, skrip, SVG aktif dan sidecar melebihi batas. Tolak permintaan worker lintas origin serta klien tanpa sesi.
- Sesuaikan Content Security Policy dengan origin Google yang dibutuhkan. Uji di staging tanpa membocorkan data ke pelacak. Hindari wildcard. Pastikan COOP kompatibel dengan popup OAuth.
- Jangan simpan token, URL privat, ID asli, nama atau caption di analytics, crash report, HAR dan screenshot. Telemetri eksternal mati secara default.
- Halaman privasi menjelaskan akses, penggunaan lokal, risiko perangkat bersama, durasi simpan, kontak yang benar saat rilis, cara putuskan akses dan hapus data. Jangan menerbitkan kontak rekaan.
