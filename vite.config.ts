import { defineConfig } from 'vite'
import { loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Served at: http://209.182.213.242/~powermecherpmtap/hcl-finerp/frontend/dist/
const PRODUCTION_BASE = '/~powermecherpmtap/hcl-finerp/frontend/dist/'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  // Prefer VITE_BASE_PATH from `.env` / `.env.local`; non-dev builds fall back to shared-host path
  const base =
    env.VITE_BASE_PATH ||
    (mode === 'development' || mode === 'test' ? '/' : PRODUCTION_BASE)

  return {
    plugins: [react()],
    // Required when the app is hosted in a subdirectory (not domain root)
    base,
    server: {
      host: true, // listen on localhost + LAN
      port: 5173,
      strictPort: true,
      open: true,
      proxy: {
        '/api': {
          target: 'http://localhost:3000',
          changeOrigin: true,
        },
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.indexOf('node_modules/react-dom') !== -1 || id.indexOf('node_modules/react/') !== -1) {
              return 'react-vendor'
            }
            if (id.indexOf('node_modules/react-router') !== -1) {
              return 'router'
            }
            if (id.indexOf('node_modules/xlsx') !== -1) {
              return 'xlsx'
            }
          },
        },
      },
    },
    test: {
      environment: 'node',
      include: ['tests/**/*.test.ts'],
    },
  }
})
