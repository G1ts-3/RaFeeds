import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import brand from './src/app/brand.json'
export default defineConfig(({ mode }) => {
  const name = loadEnv(mode, process.cwd()).VITE_APP_NAME || brand.name
  return {
    server: {
      watch: { ignored: ['**/.tmp/**', '**/test-results/**', '**/playwright-report/**'] },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.tmp/**', '**/RaFeeds-*.zip'] },
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        disable: mode.startsWith('android'),
        strategies: 'injectManifest',
        srcDir: 'src/pwa',
        filename: 'sw.ts',
        registerType: 'prompt',
        injectRegister: false,
        injectManifest: { globPatterns: ['**/*.{js,html,css,png,webp,webmanifest}'] },
        manifest: {
          id: '/',
          name,
          short_name: name,
          lang: 'id',
          display: 'standalone',
          scope: '/',
          start_url: '/',
          background_color: brand.base,
          theme_color: brand.base,
          description: 'Jelajahi arsip pribadi dari Google Drive.',
          icons: [
            { src: brand.icon, sizes: '192x192', type: 'image/png' },
            { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
      }),
    ],
  }
})
