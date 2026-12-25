import path from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const dirname = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Shree Creation',
        short_name: 'Shree Creation',
        description: 'Laser cutting, acrylic & MDF products, custom décor — Shree Creation, Jaipur',
        theme_color: '#0a0e27',
        background_color: '#0a0e27',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(dirname, './src'),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/')
          if (normalized.includes('node_modules/@firebase/firestore') || normalized.includes('node_modules/firebase/firestore')) {
            return 'vendor-firebase-firestore'
          }
          if (normalized.includes('node_modules/firebase') || normalized.includes('node_modules/@firebase')) {
            return 'vendor-firebase-core'
          }
          if (normalized.includes('node_modules/framer-motion')) {
            return 'vendor-motion'
          }
          if (normalized.includes('node_modules/react') || normalized.includes('node_modules/react-router')) {
            return 'vendor-react'
          }
        },
      },
    },
  },
})
