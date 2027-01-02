# 14 · Matriks pengujian dan bukti

Gunakan [fixture](15-FIXTURE.md) untuk pengujian deterministik. Catat status per kasus sebagai **belum diuji**, **lulus**, **gagal**, **parsial** atau **terblokir**. Kode P0 wajib untuk rilis awal. Jangan menandai lulus berdasarkan inspeksi kode saja.

## P0 · Fitur dan data

| ID | Tindakan | Hasil wajib |
|---|---|---|
| F01 | Jalankan tanpa konfigurasi dan pilih demo | Feed interaktif, badge Data contoh, tidak ada request Google. |
| F02 | Geser album Nara ke slide 3, buka profil dan kembali | Kartu, posisi dan slide tetap. Tidak ada empat post duplikat. |
| F03 | Buka kartu teks Bima dan Story tanggal 11 Des | Teks di atas media, tanggal terlihat, Story bisa dijeda, ditutup dan diputar ulang. |
| F04 | Tautkan lalu pisahkan kanal Nara IG dan TikTok | Jumlah arsip berubah sesuai pilihan. Favorit serta posisi video tetap. |
| F05 | Favorite, bookmark, batalkan satu dan reload | Kedua status independen dan tersimpan di namespace yang benar. |
| F06 | Cari nama, handle ber-underscore dan caption, gunakan filter tanpa hasil | Hasil sesuai, reset pulih, hasil lama tidak menimpa query baru. |
| F07 | Tonton sampai 12 detik, keluar sebelum selesai, buka lagi | Tombol lanjut mengarah ke posisi tersimpan. File pendek yang selesai tidak muncul di Lanjut menonton. |
| F08 | Ganti tema, zoom 200%, keyboard, Back, VoiceOver atau TalkBack | Fokus, label, dialog dan aksi utama tetap dapat diakses. |
| F18 | Unduh dari grid, pratinjau tekan lama dan layar penuh. Ketuk nomor slide untuk mengganti pilihan, batalkan, lalu unduh seluruh album campuran. | Dialog muncul di tengah layar dengan pratinjau terlipat dan menunggu konfirmasi. Pilihan tunggal mengikuti ID meski urutan berubah. Semua file asli diterima masing-masing sekali. Batal dan Kembali menutup dialog dan mempertahankan posisi. |
| D01 | Parser nama valid, tanggal kabisat, format asing dan file dengan hari salah | Tidak menebak data invalid. Handle utuh. |
| D02 | Tambahkan sidecar terlambat, duplikat index, MIME salah dan file di luar root | Hanya grup sah digabung. Data berbahaya ditolak. |
| D03 | Simulasikan halaman kosong dengan nextPageToken, crash di tengah scan dan ulangi | Upsert idempoten tanpa halaman hilang. |
| D04 | File masuk saat bootstrap, perubahan dikirim dua kali | Tepat satu post, checkpoint tersimpan atomik. |
| D05 | Rename, pindah subtree, revoke, perubahan sumber dan dua root tumpang tindih | Item valid bertahan, item tanpa akses hilang dari semua query dan cache. |
| D06 | Simulasikan hasil tak lengkap, 401, 403, 404, 429 dan 5xx | Pesan sesuai sebab, retry terbatas, tidak ada penghapusan sumber. |
| D07 | Uji 50.000 row, waktu identik, lebih dari 100 halaman dan pencarian | Hitungan unik cocok, tidak ada lompatan atau penggandaan pada pagination stabil. |
| D08 | Buka dengan indeks kosong dan tersimpan, unggah ke Drive simulasi, muat ulang di empat menu, aktifkan Hemat data, sembunyikan saat respons tertahan lalu kembali dan putus-sambung jaringan | Verifikasi akun sebelum membaca perubahan. Periksa segera saat dibuka, kembali aktif, online atau dimuat ulang dan tiap 30 detik selama aktif. Hentikan permintaan otomatis saat tersembunyi atau offline. Klip baru masuk setelah video aktif. Penanda rusak pulih otomatis dan izin parsial tetap memungkinkan pembaruan file lain. |
| D09 | Buka indeks lama dan arsip baru berisi MP4 YouTube dengan spasi di kanal dan judul. Filter, buka kanal, putar, lompat melewati 4 GiB, lanjutkan dari Koleksi, lalu simpan ke HP. | Kanal dan judul utuh, tanda lama tetap ada, permintaan video besar terbatas per bagian. Periksa suara dan posisi di awal, tengah dan akhir video 4 jam di HP. Cocokkan ukuran unduhan dengan Drive dan uji putus-sambung saat menyimpan. |
| V05 | Temukan MKV yang sebelumnya terlewat. Tahan kartu untuk pratinjau, lalu ketuk kartu dan geser dari area video menuju postingan lain. Uji putar di HP, seek dan posisi byte di atas 4 GiB. | Pratinjau bergerak di kartu. Satu ketukan memutar di layar video RaFeeds dengan navigasi tetap tersedia. Permintaan dibatasi 2 MiB dan permukaan lama ditutup saat berganti postingan. |
| V05 | Pada Android, tekan-tahan kartu YouTube MP4 berdurasi panjang. Ketuk kartu MKV dan periksa panah, kontrol serta bilah waktu. Buka dialog tindakan dari pemutar. | Pratinjau MP4 bergerak dengan pembacaan rentang. Permukaan MKV berada di antara toolbar dan kontrol bawah, lalu disembunyikan selama dialog terbuka. |
| D09 | Buka panel Filter Jelajah, pilih platform YouTube dan periksa pilihan kanal. Tutup dengan Selesai atau tombol Kembali Android. | Panel bulat mengelompokkan platform dan kanal, tanggal, serta sumber. Hasil memakai pilihan saat panel ditutup. Reset filter mengembalikan hasil awal. |

## P0 · Integrasi, keamanan dan perangkat

| ID | Skenario | Kriteria |
|---|---|---|
| G01 | Login akun uji, pilih sumber nyata, baca file APK lama, anak dan cucu | Laporkan jangkauan yang benar-benar ada. Bandingkan dengan sampel yang diketahui. |
| G02 | APK mengunggah satu item baru saat viewer aktif | Item muncul melalui perubahan tanpa pilih ulang. Jika tidak, otomatisasi terblokir. |
| G03 | Batalkan OAuth, matikan koneksi, tunggu sesi habis dan otorisasi lagi | Tidak ada loop atau layar privat terbuka. Identitas diverifikasi dahulu. |
| S01 | Ganti akun A ke B saat gambar dan video A masih dimuat | Nol foto, hasil, hitungan, audio, progres dan cache A yang terlihat di B. |
| S02 | Caption berisi HTML, nama aneh, URL asing, sidecar terlalu besar | Tidak ada eksekusi skrip, navigasi atau request ke host asing. |
| S03 | Inspeksi storage, cache, log, output build dan request | Tidak ada rahasia persisten, bearer dalam URL, data privat di bundle atau operasi tulis pada Drive sumber. |
| S04 | Uji dua tab, logout, Back dan rute langsung ke media terbatas | Tidak ada akses silang. Tampilan terkunci sebelum revalidasi. |
| V01 | Geser 30 klip, tahan Story, background dan kembali | Satu player aktif, timer berhenti, tidak ada audio bocor. |
| V02 | File privat besar, range awal, seek 50%, seek akhir dan batal | 206 serta Content-Range valid untuk range terpenuhi, tanpa Blob penuh. Periksa request jaringan aktual. |
| V03 | Range tidak valid, upstream mengabaikan range atau codec gagal | Error yang tepat, player tidak macet, fallback Drive bila sah. |
| V04 | Aktifkan hemat data dan reduced motion | Tanpa autoplay, prefetch klip atau animasi berlebih. |
| P01 | Pasang dari Chrome Android dan Safari iPhone, buka dari ikon | Nama, ikon, safe area, login, scroll, putar dan Back berfungsi pada dua perangkat fisik. |
| P02 | Reload deep link, offline, cache penuh, upgrade saat memutar | Shell aman, status terlihat, pembaruan tidak mengganggu pemutaran, preferensi utuh. |
| P03 | Ukur cold start, JS, heap, scroll dan cache | Angka dibandingkan dengan anggaran dokumen 10. Catat regresi dan perbaikan. |

## Cakupan minimum

- Otomatisasi Chromium dan WebKit. Layout 320×680, 360×800, 390×844, 768×1024, 1440×900 dan satu orientasi landscape. Gunakan fixture lokal. Screenshot hanya data fiktif.
- Android fisik kelas menengah menggunakan Chrome dan PWA terpasang. Jika tersedia gunakan Samsung kelas A atau perangkat setara yang benar-benar tersedia. Catat model, versi OS dan browser.
- iPhone fisik menggunakan Safari dan PWA layar utama. Uji izin, popup, mute, swipe, indikator home dan rotasi. Emulasi WebKit membantu tetapi hasilnya dicatat terpisah.
- Desktop Chrome atau Edge. Verifikasi keyboard, navigasi, lebar feed, tombol seek, ukuran teks dan status instalasi.

## P1 sebelum setiap fitur diaktifkan

Uji pengguna menonaktifkan Oshi tanpa sisa hitungan di profil, konflik favorit dua perangkat, pembaruan offline, ganti Drive, hapus salinan lokal, pin melebihi ruang, kenangan tanggal kabisat dan acak tanpa pengulangan. Jangan memasukkan fitur P1 ke menu sebelum alur dan tes terkait siap.

## Format hasil tes

```text
ID dan tanggal pengujian
Versi build, mode demo atau Drive, OS serta browser
Prasyarat dan langkah reproduksi
Hasil yang diharapkan
Hasil aktual dan pengukuran
Status dan bukti yang sudah disanitasi
Tindakan berikutnya jika gagal atau terblokir
```
