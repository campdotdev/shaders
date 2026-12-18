import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(`${root}apps/docs-tests/package.json`);
const { chromium } = require('@playwright/test');

const OUTPUT = `${root}apps/docs/public/features/reactive.png`;
const WIDTH = 624;
const HEIGHT = 618;

const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--enable-gpu'],
});

try {
  const measure = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await measure.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
  const cssWidth = await measure
    .locator('[data-scene]')
    .first()
    .evaluate((el) => el.clientWidth);

  await measure.close();

  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: Math.max(2, WIDTH / cssWidth),
  });

  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle' });
  const illustration = page.locator('[data-scene]').first();

  await illustration.scrollIntoViewIfNeeded();
  await page.waitForSelector('[data-scene="laid"]', { timeout: 60_000 });
  await page.waitForTimeout(300);
  const capture = await illustration.screenshot();

  await sharp(capture).resize(WIDTH, HEIGHT, { fit: 'fill' }).png().toFile(OUTPUT);
  console.log(`Wrote ${OUTPUT}`);
} finally {
  await browser.close();
}
