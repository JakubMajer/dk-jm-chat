import { defineConfig } from '@vite-pwa/assets-generator/config'

const full = { padding: 0, resizeOptions: { background: '#000000', fit: 'contain' } }

export default defineConfig({
  preset: {
    transparent: { sizes: [64, 192, 512], favicons: [[48, 'favicon.ico']], ...full },
    maskable: { sizes: [512], ...full },
    apple: { sizes: [180], ...full },
  },
  images: ['public/icon.svg'],
})
