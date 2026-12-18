import { defineConfig, devices } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const port = process.env.PLAYWRIGHT_PORT ?? '3100';
const serverUrl = `http://localhost:${port}`;

const readyFile = `playwright-ready-${randomUUID()}.txt`;

const failIfPortTaken = `node -e "const s = require('net').connect(${port}, 'localhost'); s.on('connect', () => { console.error('Port ${port} is taken. Set PLAYWRIGHT_PORT to a free port.'); process.exit(1); }); s.on('error', () => process.exit(0));"`;

export default defineConfig({
  testDir: '.',
  timeout: 90_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.02, threshold: 0.2 },
  },
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? serverUrl,
    trace: 'on-first-retry',
  },
  webServer: {
    command: [
      failIfPortTaken,
      'INCLUDE_DEV_ROUTES=1 pnpm turbo run build --filter=@shaders/docs --force',
      `touch ../docs/out/${readyFile}`,
      failIfPortTaken,
      `PORT=${port} pnpm --filter @shaders/docs preview`,
    ].join(' && '),
    url: `${serverUrl}/${readyFile}`,
    reuseExistingServer: false,
    timeout: 600_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      },
    },
  ],
});
