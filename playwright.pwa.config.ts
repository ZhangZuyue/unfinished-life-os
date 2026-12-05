import { defineConfig } from '@playwright/test'

export default defineConfig({
  testMatch: '**/*.pwa.ts',
  timeout: 90_000,
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
})
