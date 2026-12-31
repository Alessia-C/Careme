import { defineConfig, devices } from '@playwright/test';
import { BYPASS_STATE_PATH } from './e2e/global-setup';

const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',

  grepInvert: process.env.CI ? undefined : /@visual/,

  use: {
    baseURL,
    // Against a deployment the traces would record the bypass cookie.
    trace: process.env.E2E_BASE_URL ? 'off' : 'on-first-retry',
    storageState: process.env.E2E_BASE_URL ? BYPASS_STATE_PATH : undefined,
    screenshot: 'only-on-failure',
  },

  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' },
  },
  snapshotPathTemplate:
    '{testDir}/__screenshots__/{projectName}/{testFilePath}/{arg}{ext}',

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],

  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'npm run build && npm run preview -- --host 127.0.0.1',
        // The public Turnstile test site key: its widget hands out a token
        // without a challenge, and the API is mocked in these tests.
        env: { VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' },
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
