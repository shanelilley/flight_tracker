import { defineConfig } from '@playwright/test';

// End-to-end tests run the production bundle (`npm run build` first) against simulated traffic,
// so they need no API keys and never touch the live flight-data providers.
const PORT = 8091;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  forbidOnly: CI,
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Locally use the installed Edge; CI installs Playwright's Chromium.
    channel: CI ? undefined : 'msedge',
    launchOptions: {
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    },
  },
  webServer: {
    command:
      "node -e \"require('fs').rmSync('.data-e2e',{recursive:true,force:true})\" && node --disable-warning=ExperimentalWarning apps/server/dist/index.js",
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: !CI,
    timeout: 60_000,
    env: {
      PORT: String(PORT),
      HOST: '127.0.0.1',
      PROVIDERS: 'mock',
      MOCK_AIRCRAFT: '220',
      DATA_DIR: '.data-e2e',
      LOG_LEVEL: 'warn',
    },
  },
});
