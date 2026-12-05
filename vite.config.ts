import { defineConfig } from 'vitest/config'
import tailwind from '@tailwindcss/vite'
import { buildServiceWorker } from './pwa/build.ts'
export default defineConfig({
  base: './',
  plugins: [tailwind(), buildServiceWorker()],
  test: { include: ['tests/**/*.unit.ts'] },
})
