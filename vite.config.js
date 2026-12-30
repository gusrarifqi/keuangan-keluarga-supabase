import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'logo.png'],
      workbox: {
        runtimeCaching: [
          {
            urlPattern:
              /^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com)\/(npm\/idn-finlogos|gh\/Adekabang\/indonesia-logo-library)/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'wallet-bank-logos',
              expiration: {
                maxEntries: 80,
                maxAgeSeconds: 60 * 60 * 24 * 90,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      manifest: {
        name: 'Keuangan Keluarga',
        short_name: 'Keuangan',
        description: 'Aplikasi Pencatatan Keuangan Keluarga',
        theme_color: '#8C6D56',
        background_color: '#FAF8F5',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: 'logo.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'logo.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
    }),
  ],
});
