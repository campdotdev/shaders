import { expect, test } from '@playwright/test';

import { waitForShader } from './helpers';

test('gamut probe — sRGB and P3 output paths both render without error', async ({ page }) => {
  const pageErrors: Error[] = [];

  page.on('pageerror', (error) => pageErrors.push(error));

  await page.goto('/dev/gamut-probe?visualTest=1');
  await page.locator('[data-gamut="srgb"] canvas').waitFor();
  await page.locator('[data-gamut="p3"] canvas').waitFor();
  await waitForShader(page);
  await page.waitForTimeout(200);

  for (const gamut of ['srgb', 'p3'] as const) {
    const size = await page.locator(`[data-gamut="${gamut}"] canvas`).evaluate((element) => {
      const canvas = element as HTMLCanvasElement;

      return { width: canvas.width, height: canvas.height };
    });

    expect(size.width, `${gamut} canvas width`).toBeGreaterThan(0);
    expect(size.height, `${gamut} canvas height`).toBeGreaterThan(0);
  }

  expect(pageErrors, pageErrors.map((error) => error.message).join('\n')).toHaveLength(0);
});
