# 06 · Identitas data dan IndexedDB

## Model minimum

Simpan data permanen di namespace terpisah untuk demo dan setiap akun nyata. Sertakan `space` pada indeks query. ID eksternal seperti ID postingan, user dan file selalu berupa string. Waktu absolut memakai ISO 8601 UTC. Ukuran byte dari Drive masuk sebagai string desimal dan diperiksa sebelum dikonversi.

| Store | Kunci logis dalam akun dan ruang | Kolom penting |
|---|---|---|
| `sources` | sourceKey | jenis folder atau file terpilih, rootId, status, lastSuccess, kebijakan |
| `nodes` | fileId | parents, versi, mime, nama, status, modifiedTime, createdTime, size, canDownload, sourceRefs |
| `channels` | channelKey | platform, stableAuthorId opsional, handle, displayName, avatarRef, confidence |
| `creators` | creatorKey | nama pilihan, daftar channelKey dan bukti tautan manual |
| `posts` | postKey | localRouteId, channelKey, kind, sourcePostId, caption, savedAt, publishedAt, legacyDay, sortAt, provenance |
| `assets` | fileId | postKey, slot, mime, width, height, durationMs, previewRef, state |
| `userState` | postKey | favorite, bookmarked, viewedAt, updatedAt, collectionIds |
| `playback` | fileId | positionMs, durationMs, mediaRevision, completedAt, updatedAt |
| `sync` | sourceKey atau scope sinkron bersama | cursor, pendingPages, coveredRoots, aclState, generation |
| `cacheIndex` | fileId + versi + varian | ukuran, waktu akses, kategori, status pin |

Kunci gabungan gunakan tuple terstruktur atau encoding tanpa tabrakan. `accountKey` diambil dari identitas akun yang diverifikasi, misalnya `about.user.permissionId` jika tersedia. Jika tidak jelas, hentikan pembukaan namespace. Jangan gunakan email tampilan sebagai satu-satunya identitas. `space` bernilai `creator` atau `oshi`. Area peninjauan tetap di luar hasil publik tiap ruang.

## Normalisasi

1. Satu file Drive adalah satu aset per ruang. Jika dua sumber mencakup file yang sama, gabungkan `sourceRefs`. Hilangnya satu sumber tidak menghilangkan aset yang masih valid di sumber lain.
2. Gunakan ID kreator dari platform bila ada. Jika hanya handle tersedia, buat identitas sementara per platform dan sumber. Simpan ejaan asli. Nama kanal tanpa bukti tidak otomatis digabung lintas platform.
3. Post dengan bukti kuat memakai tuple `[platform, channelKey, sourcePostId]`. Tanpa ID kuat, kuncinya `[legacy, fileId]`. Satu sumber yang menyimpan salinan duplikat boleh menyimpan beberapa aset untuk slot yang sama, tetapi tampilkan satu pilihan utama bila bukti duplikasi cukup.
4. Carousel membutuhkan identitas post yang sama dan urutan eksplisit. Simpan indeks mulai 0, tampilkan mulai 1. Slot atau urutan yang meragukan masuk peninjauan. Jangan satukan dua postingan hanya karena tanggal sama.
5. Jika metadata datang terlambat, alihkan referensi post lama dalam satu transaksi. Gabungkan favorit atau bookmark dengan operasi OR, simpan progres per aset, pertahankan alias rute dan hindari mencampur akun. Pisahkan perubahan identitas berisiko untuk ditinjau.
6. Pemetaan kreator adalah hubungan terpisah dari identitas post. Memisahkan kanal harus mengembalikan tampilan asal tanpa menghapus data pengguna.

## Penyortiran dan pencarian

- Urutan terbaru menggunakan `savedAt` tepercaya, lalu `createdTime` Drive, lalu tanggal kalender hasil parser. Tampilkan label yang sesuai, seperti “Diarsipkan 12 Des”. Waktu Drive dan waktu unggah sosial bisa berbeda.
- Filter tanggal asli memakai `publishedAt` jika diketahui. Untuk tanggal tanpa waktu, simpan `YYYY-MM-DD` dan presisi hari. Gunakan aturan tanggal lokal yang konsisten tanpa mengarang jam di layar.
- Indeks timeline memakai `[space, visibility, sortAt, postKey]`, indeks kanal memakai `[space, channelKey, sortAt, postKey]`, dan indeks progres memakai `[space, updatedAt]`. Jangan pakai boolean mentah sebagai kunci IndexedDB. Gunakan string atau bilangan.
- Cursor menyimpan pasangan terakhir `sortAt + postKey`. Baca 18 post per halaman dengan batas eksklusif. Hasil seri tidak boleh muncul dua kali atau terlewat.
- Buat indeks token lokal untuk nama dan caption yang tersedia. Batasi panjang query, normalisasi Unicode dan abaikan kapital untuk pencarian. Untuk arsip besar, kerjakan pengindeksan bertahap. Saring akses sebelum menghitung hasil, badge dan saran.
- Tandai terlihat setelah ≥60% kartu tampak selama 2 detik pada tab aktif atau detail dibuka. Untuk kartu lebih tinggi dari viewport, gunakan persentase dari area yang bisa terlihat. Jangan menghapus post yang sedang dilihat dari tab Belum dilihat sebelum pengguna berpindah.

## Ketahanan data

Jalankan migrasi basis data berversi dan uji dari snapshot lama. Tutup koneksi saat `versionchange`, beri pesan bila tab lain menahan migrasi. Jangan menghapus seluruh database saat terjadi kegagalan. Pisahkan cache yang boleh dibangun ulang dari favorit dan progres. Pembuatan ulang indeks harus mempertahankan preferensi.

## P1 · Preferensi lintas perangkat

Gunakan persetujuan khusus `drive.appdata` dan ruang `appDataFolder` jika Git mengaktifkan fitur. Simpan peristiwa kecil per perangkat dengan ID operasi unik, jam logis, deviceId acak dan referensi stabil ke media. Jangan menyalin video, caption atau token. Baca seluruh halaman file konfigurasi terkait. Gabungkan secara idempoten per properti. Gunakan urutan deterministik `(logicalClock, deviceId, operationId)` dan tombstone untuk batal simpan. Simpan progres terbaru yang disengaja, termasuk mundur atau tonton ulang. Hindari satu JSON yang ditimpa dua perangkat sekaligus. Uji konflik offline dan akun berbeda. Jika fitur mati, tulis “Tersimpan di perangkat ini”.
