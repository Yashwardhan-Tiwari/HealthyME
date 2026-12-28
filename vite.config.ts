import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative base keeps Capacitor WebView + GitHub Pages subpath builds working
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'HealthyME',
        short_name: 'HealthyME',
        description: 'Offline-first hostel mess, gym, nutrition, and consistency tracker.',
        theme_color: '#0b0f17',
        background_color: '#0b0f17',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mjs}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024
      }
    })
  ],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    watch: {
      ignored: ['**/android/**', '**/dist/**']
    }
  },
  optimizeDeps: {
    entries: ['index.html'],
    exclude: ['pdfjs-dist']
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1800
  }
});
