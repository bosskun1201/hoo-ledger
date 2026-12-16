import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 45_000,
  use: {
    baseURL: process.env.HOO_E2E_URL || 'http://localhost:8080',
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    locale: 'ko-KR',
    viewport: { width: 1440, height: 1040 },
    screenshot: 'only-on-failure',
  },
})
