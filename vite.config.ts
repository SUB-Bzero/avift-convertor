/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // The codec packages locate their .wasm files relative to their own module
  // URL, which dependency pre-bundling would break in dev.
  optimizeDeps: {
    exclude: ['@jsquash/avif', '@jsquash/png', '@jsquash/webp'],
  },
  worker: {
    format: 'es',
  },
  test: {
    include: ['tests/**/*.test.ts'],
  },
})
