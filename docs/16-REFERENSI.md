# 16 · Referensi dan asumsi

Tautan teknis ini disiapkan untuk pemeriksaan implementasi. Baca ulang dokumentasi yang berlaku ketika memilih versi atau mengubah konfigurasi. Target performa, warna, nama dan urutan rilis di paket ini merupakan keputusan desain awal.

## Klien web dan tooling

- [React · Build a React app from scratch](https://react.dev/learn/build-a-react-app-from-scratch) dan [Vite · Getting started](https://vite.dev/guide/) untuk template, runtime dan build.
- [Tailwind CSS · Vite](https://tailwindcss.com/docs/installation/using-vite) dan [Vite PWA · injectManifest](https://vite-pwa-org.netlify.app/guide/inject-manifest.html) untuk CSS dan custom worker.
- [VS Code · Custom instructions](https://code.visualstudio.com/docs/agent-customization/custom-instructions) untuk perilaku file instruksi. Jika agen lain tidak memuat file secara otomatis, berikan prompt utama.

## Google dan data privat

- [GIS · Client ID dan origin](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid) serta [GIS · Token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model) untuk consent, popup, masa berlaku dan tindakan pengguna.
- [Otorisasi lintas klien](https://developers.google.com/identity/protocols/oauth2/cross-client-identity), [cakupan Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) dan [Google Picker](https://developers.google.com/workspace/drive/picker/guides/overview) untuk membatasi akses. Tetap uji keterlihatan file APK.
- [about.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/about/get), [files.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list) dan [resource File](https://developers.google.com/workspace/drive/api/reference/rest/v3/files) untuk identitas, pagination, metadata, izin dan thumbnail.
- [Drive changes](https://developers.google.com/workspace/drive/api/guides/manage-changes) serta [changes.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/changes/list) untuk cursor dan perubahan.
- [Download dan Range](https://developers.google.com/workspace/drive/api/guides/manage-downloads), [error Drive](https://developers.google.com/workspace/drive/api/guides/handle-errors) dan [folder data aplikasi](https://developers.google.com/workspace/drive/api/guides/appdata) untuk pemutaran dan opsi sinkronisasi.

## PWA dan media

- [MDN · Instalasi PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable), [Apple · Aplikasi web di iPhone](https://support.apple.com/id-id/guide/iphone/iphea86e5236/ios) dan [Chrome · Android](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en).
- [web.dev · Video lazy loading](https://web.dev/articles/lazy-loading-video), [MDN · Autoplay](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay) dan [MDN · Storage quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).
- [MDN · Range](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Range), [web.dev · Service worker dan Range](https://web.dev/articles/sw-range-requests) dan [MDN · FetchEvent.clientId](https://developer.mozilla.org/en-US/docs/Web/API/FetchEvent/clientId).
- [Cloudflare Pages · Serving pages](https://developers.cloudflare.com/pages/configuration/serving-pages/) dan [custom headers](https://developers.cloudflare.com/pages/configuration/headers/).

## Yang sudah diketahui dan yang perlu diuji

| Dasar | Status dan konsekuensi |
|---|---|
| Pengguna mempunyai APK RaKeepsake yang mengunggah hasil download ke Drive | Informasi pemilik. Pertahankan APK dan file sumber. |
| Konvensi nama historis, izin Android dan pembersihan pascaverifikasi | Ringkasan dokumentasi proyek terdahulu. Periksa sampel nyata sebelum menyatakan format masih sama. |
| Identitas akun, ID Cloud project dan root yang tersedia | Belum ditentukan. Jangan menebak atau mempublikasikan nilainya. |
| Metadata JSON v1 dan preview ringan | Kontrak usulan. Viewer wajib punya jalur lama. |
| Playback lewat worker dan jangkauan backup lama | Eksperimen yang memerlukan perangkat, izin dan sampel nyata. |
| PWA lintas platform dan anggaran performa | Sasaran implementasi. Belum ada aplikasi yang diuji melalui dokumen ini. |
