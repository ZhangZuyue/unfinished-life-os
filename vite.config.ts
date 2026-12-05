import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import tailwind from '@tailwindcss/vite'
import { buildServiceWorker } from './pwa/build.ts'
function sourceSha() {
  if (process.env.UNFINISHED_BUILD_SHA) return process.env.UNFINISHED_BUILD_SHA
  if (process.env.NODE_ENV !== 'production') return 'local'
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() }
  catch { return 'local' }
}

const prototypePath = 'reference/latest/unfinished-today-v2.html'
const prototypeSha = createHash('sha256').update(readFileSync(new URL(prototypePath, import.meta.url))).digest('hex')

export default defineConfig({
  define: {
    __BUILD_INFO__: JSON.stringify({ version: 'Claude v2 · 愿景交接', commit: sourceSha(), prototypePath, prototypeSha }),
  },
  base: './',
  plugins: [tailwind(), buildServiceWorker()],
  build: {
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'validation', test: /[\\/]node_modules[\\/]zod[\\/]/ }] } },
    },
  },
  test: { include: ['tests/**/*.unit.ts'] },
})
