# Mulai di VS Code

Buka folder proyek, aktifkan mode agen dengan akses workspace, lalu salin isi blok pertama. Instruksi ini juga bisa dipakai bersama edisi satu file yang dilampirkan ke AI. Simpan pekerjaan di folder viewer tersendiri.

## Prompt utama

```text
Bangun RaFeeds, PWA arsip pribadi pendamping RaKeepsake. Kerjakan kodenya sampai berjalan. Baca AGENTS.md, README.md, STATUS.md, lalu docs/01–04, 12 dan 15. Baca kontrak teknis yang relevan sebelum mengubah modul terkait. Kalau aku memberikan satu Markdown gabungan, pakai bagian dengan nama file yang sama sebagai acuannya. Buat STATUS.md lokal bila belum ada.

Cek isi workspace, git status kalau ada, runtime dan lockfile. Pertahankan file yang sudah ada. Jangan menimpa dokumen ini dengan scaffold. Jangan sentuh repo Android, kredensial, izin berbagi atau file sumber di Drive. Ikuti React + TypeScript strict + Vite, PWA mobile-first untuk Android/iOS, satu aplikasi yang juga enak dipakai di desktop. Gunakan bahasa Indonesia untuk UI.

Mulai dari tahap M0 lalu M1. Bikin demo lokal interaktif dengan data fiktif, gambar lokal dan video pendek yang benar-benar bisa diputar. Arah visual ada di 03 dan 04. Gabungkan kepadatan timeline X, galeri dan Story ala Instagram, dan swipe video vertikal ala TikTok dengan identitas RaFeeds sendiri. Setelah demo dipilih, tampilkan konten segera. Hindari landing page promosi, dashboard statistik, tombol kosong, konten acak dari internet atau angka sosial palsu.

Jalankan aplikasi, uji alur utama dan periksa layout HP serta desktop. Lanjutkan ke M2–M5 sesuai dependensi tanpa menunggu persetujuan di tiap tahap. Bila OAuth, file uji, perangkat fisik atau akses hosting belum tersedia, tulis hambatan spesifik, pakai adapter simulasi yang ditandai jelas dan selesaikan bagian independen. Jangan mengklaim akses Drive, playback atau instalasi perangkat nyata jika belum terbukti. Jangan menambah scope atau menerbitkan aplikasi tanpa persetujuanku.

Buat skrip dan jalankan lint, typecheck, unit/integrasi, build, preview production dan E2E yang tersedia. Perbaiki kegagalan dalam lingkup proyek. Perbarui STATUS.md dengan bukti, ukuran build dan pekerjaan tersisa. Di akhir berikan cara menjalankan dari terminal VS Code, URL lokal yang benar-benar aktif bila ada, fitur yang bisa dicoba dan pengujian yang belum bisa dilakukan. Tahap M6 dikerjakan setelah MVP stabil sesuai prioritasku.
```

## Prompt lanjut setelah pindah sesi

```text
Lanjutkan RaFeeds dari STATUS.md dan kode aktual. Cocokkan bukti pengujian dengan kondisi repo. Pilih pekerjaan MVP terdepan yang masih terbuka, baca dokumen yang dirujuk, implementasikan, uji, perbaiki dan perbarui status. Pertahankan perubahan pengguna dan desain yang sudah sesuai. Kalau dependensi eksternal belum tersedia, teruskan pekerjaan independen. Laporkan reproduksi dan hasil yang bisa kucek.
```

## Prompt untuk meninjau desain di layar nyata

```text
Buka demo RaFeeds dengan data tetap docs/15. Bandingkan Beranda, Profil, Video dan Koleksi dengan docs/02–04 di 360×800, 390×844, 768×1024 dan 1440×900. Periksa sentuhan, fokus keyboard, safe area, kontras teks di video terang, caption panjang, foto landscape, pemulihan scroll dan satu video aktif. Catat masalah berdasarkan dampak, perbaiki, lalu bandingkan tampilan sebelum dan sesudah dengan data demo saja. Bedakan emulasi dari pengujian iPhone atau Android fisik.
```

## Prompt untuk uji integrasi saat Google sudah siap

```text
Jalankan pemeriksaan M2 dan M4 dari docs/07, 10 dan 14 dengan akun uji yang aku sambungkan sendiri. Baca sampel APK lama dan baru hanya di sumber yang kupilih. Uji file kecil, album, video panjang, seek, koneksi terputus dan pergantian akun. Jangan ubah berkas atau izin Drive. Tulis hasil tanpa data pribadi, token atau ID asli. Jelaskan perbedaan akses, kegagalan format dan masalah streaming secara terpisah.
```
