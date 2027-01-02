# 09 · Kontrak metadata opsional untuk RaKeepsake

**Usulan format v1.** Belum ada kepastian bahwa APK saat ini membuat metadata ini. Viewer harus tetap jalan untuk arsip lama. Dokumen ini tidak memberikan instruksi untuk mengubah APK dalam tugas implementasi viewer.

## Pemisahan kerja

| Sistem | Tanggung jawab |
|---|---|
| RaKeepsake yang ada | Menyimpan dan mengunggah media sesuai pengaturan pengguna. Menjaga verifikasi unggahan sebelum pembersihan lokal. |
| RaFeeds | Membaca media yang diizinkan, menyusun indeks, menampilkan dan mencatat interaksi lokal. |
| Peningkatan APK di masa depan | Setelah upload media terverifikasi, opsional mengirim berkas pendamping JSON di folder yang sama. |

Gunakan satu berkas `rk-post-<id-aman>.v1.json` per postingan dan akun tujuan. ID file Drive asli hasil upload menentukan media yang dituju meski namanya berubah. Jika memungkinkan, APK juga membuat preview kecil terpisah dan mencantumkan `previewFileId`. Setiap preview harus berada dalam sumber yang diizinkan dan tidak muncul sebagai postingan tambahan.

## Contoh fiktif satu album

```json
{
  "schemaVersion": 1,
  "platform": "instagram",
  "kind": "post",
  "sourcePostId": "ig_demo_701",
  "creator": {
    "id": "ig_demo_nara",
    "handle": "nara.kota",
    "name": "Nara Kota"
  },
  "caption": "Kereta terakhir sebelum hujan.",
  "publishedAt": "2026-12-12T10:07:00Z",
  "savedAt": "2026-12-12T11:15:00Z",
  "assets": [
    {
      "fileId": "demo_ig_1",
      "index": 0,
      "mimeType": "image/jpeg"
    },
    {
      "fileId": "demo_ig_2",
      "index": 1,
      "mimeType": "image/jpeg"
    },
    {
      "fileId": "demo_ig_3",
      "index": 2,
      "mimeType": "image/jpeg"
    },
    {
      "fileId": "demo_ig_4",
      "index": 3,
      "mimeType": "image/jpeg"
    }
  ]
}
```

## JSON Schema v1

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "schemaVersion",
    "platform",
    "kind",
    "sourcePostId",
    "creator",
    "savedAt",
    "assets"
  ],
  "properties": {
    "schemaVersion": {
      "const": 1
    },
    "platform": {
      "enum": [
        "instagram",
        "x",
        "tiktok",
        "showroom",
        "idn",
        "youtube"
      ]
    },
    "kind": {
      "enum": [
        "post",
        "story",
        "short",
        "live"
      ]
    },
    "sourcePostId": { "type": "string", "minLength": 1, "maxLength": 256 },
    "creator": {
      "type": "object",
      "additionalProperties": false,
      "required": [
        "handle"
      ],
      "properties": {
        "id": { "type": "string", "minLength": 1, "maxLength": 256 },
        "handle": {
          "type": "string",
          "minLength": 1,
          "maxLength": 128
        },
        "name": { "type": "string", "minLength": 1, "maxLength": 256 }
      }
    },
    "caption": {
      "type": "string",
      "maxLength": 16000
    },
    "publishedAt": {
      "type": "string",
      "format": "date-time"
    },
    "savedAt": {
      "type": "string",
      "format": "date-time"
    },
    "assets": {
      "type": "array",
      "minItems": 1,
      "maxItems": 100,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "fileId",
          "index",
          "mimeType"
        ],
        "properties": {
          "fileId": {
            "type": "string",
            "pattern": "^[a-zA-Z0-9_-]{1,256}$"
          },
          "index": {
            "type": "integer",
            "minimum": 0,
            "maximum": 99
          },
          "mimeType": {
            "type": "string",
            "pattern": "^(image/(jpeg|png|webp|avif|heic|gif)|video/(mp4|webm|quicktime|x-matroska|matroska))$"
          },
          "previewFileId": {
            "type": "string",
            "pattern": "^[a-zA-Z0-9_-]{1,256}$"
          },
          "durationMs": {
            "type": "integer",
            "minimum": 0,
            "maximum": 864000000
          }
        }
      }
    }
  }
}
```

## Validasi tambahan

1. Hanya proses file pendamping pada sumber yang disetujui dengan pola dan versi dikenal. Batasi ukuran input 256 KiB sebelum parsing. Tolak bentuk lain, kode aktif, key tambahan dan waktu tanpa zona. Aktifkan pemeriksaan format date-time. Untuk versi baru, simpan status tidak didukung dan lanjutkan parsing lama secara aman.
2. ID Creator dan Post bersifat string. Jika tidak tersedia ID post stabil, pertahankan mode file lama. Jangan membuat ID yang bergantung pada caption atau waktu semata.
3. Pastikan indeks unik dan berurutan dari 0, fileId unik dan preview tidak merujuk dirinya sendiri. Urutkan array menurut index. Validasi ekstensi, tipe byte, MIME dan hubungan parent lewat API. Metadata tidak dapat memberikan izin ke berkas di luar sumber.
4. Bila media belum lengkap, sajikan slot yang valid dan status “Menunggu 1 file” serta coba ulang saat sinkron berikutnya. Jika satu file mengklaim dua post yang berbeda, tahan penggabungan dan tampilkan konflik di peninjauan.
5. Tampilkan caption sebagai teks biasa. Hilangkan data sensitif seperti token, cookies, URL berparameter rahasia, alamat email dan path lokal dari format sumber. Metadata tidak boleh menentukan akun aktif atau membuka ruang tersembunyi.
6. Apabila pengguna memindahkan media, verifikasi ulang akses melalui ID. Hindari menyalin foto ke storage baru hanya untuk mempertahankan album. Jika referensi akses tidak valid, jangan menampilkan salinan cache privat.
7. Pembaruan sidecar untuk post yang sama harus idempoten. Simpan referensi versi terbaru yang sah. Tangani konflik otoritas secara eksplisit dan pertahankan indeks terakhir yang tervalidasi jika versi baru rusak dan izin masih sah.

## Uji kontrak dengan APK di masa depan

Gunakan album fiktif empat file. Hentikan satu upload, lakukan retry, terbitkan metadata setelah verifikasi lalu ubah judul satu aset. Hasil yang diinginkan satu album empat slide dengan urutan tetap. Pastikan penghapusan lokal APK mengikuti aturan verifikasi asli dan tidak bergantung pada keberhasilan viewer. Sidecar tidak otomatis memberikan klien web akses ke media privat.
