import { defineConfig } from 'vitest/config'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
  base: './',
  plugins: [tailwind()],
  test: { include: ['tests/**/*.unit.ts'] },
})
