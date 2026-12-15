import { defineConfig } from '@playwright/test'

const baseURL = process.env.READ_URL || 'http://127.0.0.1:5181/'
const remote = new URL(baseURL).protocol === 'https:'
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  timeout: remote ? 90_000 : 35_000,
  expect: { timeout: remote ? 25_000 : 7_000 },
  fullyParallel: true,
  workers: remote ? 2 : 3,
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
