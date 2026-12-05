import { defineConfig } from 'vitest/config'
import tailwind from '@tailwindcss/vite'
import { buildServiceWorker } from './pwa/build.ts'
export default defineConfig({
  base: './',
  plugins: [tailwind(), buildServiceWorker()],
  build: {
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'validation', test: /[\\/]node_modules[\\/]zod[\\/]/ }] } },
    },
  },
  test: { include: ['tests/**/*.unit.ts'] },
})
