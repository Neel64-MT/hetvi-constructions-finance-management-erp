import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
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
})
