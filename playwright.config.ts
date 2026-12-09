import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:5173', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    { command: 'npm run db:migrate && npm run dev:api', url: 'http://localhost:8787/api/health', timeout: 120_000, reuseExistingServer: !process.env.CI },
    { command: 'npm run dev:web', url: 'http://localhost:5173', timeout: 60_000, reuseExistingServer: !process.env.CI },
  ],
});
