import { defineConfig } from '@playwright/test'

const baseURL = process.env.READ_URL || 'http://127.0.0.1:5181/'
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  timeout: 35_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL, locale: 'zh-CN', viewport: { width: 1366, height: 820 },
    channel: process.env.PW_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: process.env.READ_URL ? undefined : {
    command: 'npm run dev -- --host 127.0.0.1 --port 5181 --strictPort --bypass-lock',
    url: baseURL, reuseExistingServer: true, timeout: 45_000,
  },
})
