import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  build: {
    assetsDir: 'site-assets',
  },
  plugins: [react()],
})
