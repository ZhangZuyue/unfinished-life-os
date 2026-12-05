import { defineConfig } from '@playwright/test'

export default defineConfig({
  testMatch: '**/*.pwa.ts',
  timeout: 60_000,
})
