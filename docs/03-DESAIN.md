# 03 · Desain antarmuka

## Arah visual

Rasa pertama saat membuka RaFeeds harus seperti masuk ke timeline pribadi. Di layar HP, mata langsung melihat wajah kreator, foto atau video. Navigasi tenang, ruang antarpost cukup untuk memisahkan konteks. Gunakan identitas RaFeeds sendiri dan aset yang diizinkan.

| Inspirasi | Pola yang diambil | Penyesuaian RaFeeds |
|---|---|---|
| X | Nama, handle, tanggal dan teks mudah dipindai. Media opsional di bawah teks. | Sumber kecil di samping waktu. Aksi utama favorit dan simpan. |
| Instagram | Deret Story, foto selebar konten, carousel, profil berbentuk grid. | Ring mint untuk arsip belum dilihat. Grup lama diberi tanggal. |
| TikTok | Satu video per layar, swipe vertikal, aksi di kanan, caption di kiri bawah. | Aksi profil, favorit, simpan dan suara. Tampilkan progres pemutaran. |

Hindari menyalin logo, aset, nama fitur bermerek atau susunan layar secara persis. Jangan menambahkan sidebar analitik, banner pemasaran, tombol unggah, angka sosial fiktif, kartu bertumpuk atau dekorasi yang bersaing dengan media.

## Warna dan identitas

Logo orisinal memakai simbol huruf **a** dengan sudut kanan bawah berbentuk ekor bookmark yang mengapit titik mint `#75E2BF` (serta versi gelap `#138968` di latar terang), disertai wordmark **rafeeds.** bertitik mint. Saat aplikasi pertama kali dibuka, tampil animasi pembuka vektor yang menampilkan tiga baris feed bergeser di dalam lingkaran mint simbol sebelum bertransformasi menjadi wordmark penuh. Nama dan URL tetap dibaca dari konfigurasi `src/app/brand.json`.

| Token CSS | Gelap | Terang | Pemakaian |
|---|---|---|---|
| `--bg` | `#101315` | `#FFFFFF` | Latar halaman |
| `--surface` | `#1A1F22` | `#F3F6F5` | Sheet, input dan panel kecil |
| `--text` | `#F4F7F6` | `#14201E` | Teks dan ikon utama |
| `--muted` | `#ADB9B6` | `#51645F` | Waktu, sumber dan handle |
| `--accent` | `#75E2BF` | `#076B53` | Teks aksi, ring dan fokus |
| `--on-accent` | `#09231D` | `#FFFFFF` | Isi tombol utama |
| `--favorite` | `#FF8295` | `#B31E4B` | Hati aktif |
| `--danger` | `#FF9994` | `#A82E29` | Kesalahan atau aksi penghapusan lokal |
| `--rule` | `#2A3435` | `#E1E8E6` | Garis tipis jika ruang saja belum cukup |

Tema default mengikuti sistem. Sediakan **Sistem / Terang / Gelap**. Video imersif selalu menggunakan kanvas hitam dengan teks putih di atas lapisan hitam lokal yang cukup pekat. Warna aksen hanya untuk status bermakna. Gunakan ikon terisi dan label untuk memperjelas keadaan.

## Skala komponen

| Elemen | Spesifikasi |
|---|---|
| Huruf | `system-ui, -apple-system, "Segoe UI", sans-serif`. Tanpa unduhan font wajib. |
| Judul halaman | 24/30 px, 700. Nama profil 21/27 px, 650 atau 700. |
| Nama kreator | 15/21 px, 600. Handle dan waktu 13/18 px, 400. |
| Isi | 16/23 px. Caption 15/22 px. Label navigasi 12/16 px. Gunakan rem dan dukung zoom. |
| Spasi | Kelipatan 4 px. Padding konten 16 px di HP, 24 px di desktop. Jarak antarposting 24 px. |
| Kontrol | Hit area 48×48 px untuk aksi utama, minimal 44×44 px untuk lainnya. Ikon 22–24 px, satu keluarga Lucide. |
| Avatar | Feed 38 px, Story 56 px, profil 76 px. Fallback berupa inisial dari nama yang tersedia. |
| Bentuk | Tombol 10 px, sheet 18 px di bagian atas, media desktop 12 px. Foto tepi ke tepi di HP boleh bersudut lurus. |
| Gerak | Perubahan state 120–180 ms, sheet 200 ms. Gunakan opacity dan transform. Hindari parallax, blur berat dan animasi terus-menerus. |

## Layout responsif

| Lebar CSS | Navigasi dan isi |
|---|---|
| 320–599 px | Header 52 px plus inset atas. Bottom nav 60 px plus inset bawah. Beranda satu kolom. Grid tiga kolom dengan gap 2 px. |
| 600–959 px | Rail kiri 72 px. Feed maksimum 600 px. Grid profil 3–4 kolom minimum 148 px jika muat. |
| 960–1279 px | Navigasi kiri 200 px, feed 600–640 px di tengah area isi. Tidak perlu kolom kanan saat sempit. |
| ≥1280 px | Container maksimum 1240 px. Kolom 220 / fleksibel 640 / 280 px, gap 32 px. Kanan untuk lanjut menonton dan kreator terbaru, hanya jika ada. |

Di layar pendek atau landscape, beri ruang utama ke konten. Pakai `100dvh` dengan fallback `100vh` dan `env(safe-area-inset-*)`. Bottom nav berada di alur layout atau sediakan padding bawah yang setara, jangan menutup kontrol seek. Mode Video menyisakan navigasi tipis atau tombol keluar yang jelas. Sembunyikan navigasi utama ketika Story atau pemutar penuh terbuka.

## Perilaku aksesibel

- Gunakan landmark, heading yang berurutan, nama tombol dalam bahasa Indonesia, `aria-pressed` untuk favorit, dan `aria-current` untuk navigasi. Label emoji atau ikon saja tidak cukup.
- Teks biasa minimal 4,5:1, elemen kontrol dan indikator fokus minimal 3:1 terhadap latar terkait. Garis dekoratif tidak memikul makna sendirian. Uji juga foto putih.
- Sediakan fokus keyboard kontras, Escape, tombol alternatif gesture, dan pengembalian fokus saat menutup dialog. Jangan menyerap tombol panah ketika mengetik di input.
- `prefers-reduced-motion` menonaktifkan transisi dekoratif, autoplay dan perpindahan Story otomatis. Zoom 200% tidak boleh memotong kontrol. Jangan menonaktifkan pinch zoom.
- Pakai deskripsi asli jika ada. Fallback singkat seperti “Foto 2 dari 4, @nara.kota” tanpa menebak isi gambar. Tampilkan track subtitle jika tersedia.
- Saat metadata belum datang, placeholder mengikuti rasio media dan tidak membuat feed melompat. Informasi error dibaca pembaca layar sekali.
