# 12 · Urutan pengerjaan

Kerjakan tahap berdasarkan dependensi dan perbarui [status](../STATUS.md). Jangan berhenti hanya karena akun Google atau iPhone belum tersedia. Jika jalur integrasi tertahan, siapkan adapter, simulator dan tes lain yang tetap bisa dijalankan.

## M0 · Workspace aman dan fondasi

- [ ] Identifikasi repo, runtime, package manager dan lockfile. Lindungi dokumen, kode lama dan konfigurasi pribadi. Terapkan [setup](13-SETUP-RILIS.md).
- [ ] Siapkan Vite React TS strict, tema, CSS, router, lint, test runner, skrip build dan environment demo tanpa Google.
- [ ] Implementasikan kontrak adapter, data fixture tetap, isolasi namespace dan smoke test.
- [ ] Buktikan fresh install, dev dan build sukses. Laporkan command aktual dan perbedaan dari spesifikasi.

## M1 · Alur demo utuh

- [ ] Selesaikan alur Mulai → Demo → Beranda → Album → Profil → kembali dengan posisi utuh.
- [ ] Implementasikan Story, kartu X, swipe Video, Live Replay dengan seek, Jelajah, Favorit, Tersimpan, Riwayat dan pengaturan dasar.
- [ ] Simpan state lokal, uji reload, tema, keyboard, reduced motion, kondisi media gagal dan responsif. Tidak ada aksi kosong.
- [ ] Tinjau screenshot fiktif dan jalankan tes demo. Mulai eksperimen M2 dan video Range segera setelah adapter siap.

## M2 · Bukti akses Drive dan streaming awal

- [ ] Siapkan OAuth dan Picker opsional. Verifikasi identitas, scope dan pemilihan sumber.
- [ ] Jalankan matriks akses APK lama, anak folder, file pilihan dan upload baru. Bedakan apakah izin hanya file pilihan atau cukup untuk sinkronisasi.
- [ ] Buktikan request media kecil dan Range pada file privat besar dengan satu klien. Catat kegagalan CORS atau izin secara terpisah.
- [ ] Tanpa bukti nyata, tandai M2 parsial dan teruskan M3–M5 memakai data uji. Jangan menaikkan scope otomatis.

## M3 · Indeks nyata dan ketahanan data

- [ ] Traversal dan pagination, parser lama, metadata v1, grouping, filter ruang, profil gabungan, pembatalan tautan dan tinjauan.
- [ ] Sinkronisasi perubahan idempoten, pemulihan crash, perpindahan folder, revoke, file hilang dan hasil tidak lengkap.
- [ ] Buktikan paginasi tanpa duplikasi, alur akun A ke B, indeks 50.000 row sintetis dan pembaruan saat aplikasi terlihat.

## M4 · Pemutaran privat dan PWA

- [ ] Integrasikan adapter media tervalidasi, batas cache, satu pemutar aktif, hemat data dan pemulihan posisi.
- [ ] Buat ikon nyata, manifest, service worker, update tertunda, shell offline dan bantuan instalasi.
- [ ] Uji video privat, seek dan login saat terpasang di perangkat fisik. Fallback eksternal harus diberi status terbatas.
- [ ] Jika jalur statis gagal, laporkan bukti dan opsi sesuai dokumen 10. Selesaikan fitur yang tetap berfungsi.

## M5 · Kelayakan rilis

- [ ] Jalankan seluruh [uji P0](14-UJI.md), ukur performa, cek aksesibilitas, inspeksi bundle, privasi dan kebocoran data.
- [ ] Lengkapi petunjuk lokal di README, setup origin, laporan perangkat, batasan aktual, prosedur upgrade serta rollback. Siapkan artefak build. Deployment publik memerlukan instruksi pemilik.
- [ ] Sebut “MVP terverifikasi” hanya bila seluruh P0 lulus termasuk pengujian fisik yang diwajibkan. Jika belum lengkap, jelaskan tepat fitur mana yang dapat digunakan.

## M6 · Setelah MVP

Urutan usulan adalah Belum dilihat dan Acak, Kenangan untuk tanggal yang punya arsip tahun lalu, koleksi bernama, Ruang Oshi, sinkronisasi preferensi lintas perangkat, akun tambahan dan offline pilihan. Uji tiap fitur serta batas privasinya sebelum mengaktifkan fitur berikutnya. Jangan mengaktifkan otomatis hanya karena kontrol UI sudah digambar.

## Syarat umum untuk menutup pekerjaan

Fitur utama harus dapat dicoba dari UI, gagal dengan aman, diuji dalam skenario positif dan negatif, serta bisa dijalankan ulang dari dokumentasi tanpa rahasia. Simulasi, emulasi, pengukuran desktop dan hasil ponsel fisik dicatat terpisah.
