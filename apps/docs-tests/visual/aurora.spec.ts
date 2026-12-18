import { expect, test } from './fixtures';
import { waitForShader } from './helpers';

test('Aurora — default story', async ({ page }) => {
  await page.goto('/components/aurora?visualTest=1');
  await waitForShader(page);
  await expect(page.locator('canvas').first()).toHaveScreenshot('aurora-default.png');
});

test('Aurora — the curtains are not flat', async ({ page }) => {
  await page.goto('/components/aurora?visualTest=1');
  await waitForShader(page);

  const shot = await page.locator('canvas').first().screenshot();
  const spreads = await page.evaluate(async (pngBase64) => {
    const response = await fetch(`data:image/png;base64,${pngBase64}`);
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');

    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d')!;

    context.drawImage(bitmap, 0, 0);

    const spreadAcross = (yFraction: number) => {
      const y = Math.min(bitmap.height - 1, Math.floor(bitmap.height * yFraction));
      const row = context.getImageData(0, y, bitmap.width, 1).data;
      let darkest = Number.POSITIVE_INFINITY;
      let brightest = Number.NEGATIVE_INFINITY;

      for (let step = 0; step <= 200; step += 1) {
        const x = Math.min(bitmap.width - 1, Math.floor((bitmap.width * step) / 200));
        const luminance = ((row[x * 4] ?? 0) + (row[x * 4 + 1] ?? 0) + (row[x * 4 + 2] ?? 0)) / 3;

        darkest = Math.min(darkest, luminance);
        brightest = Math.max(brightest, luminance);
      }

      return brightest - darkest;
    };

    return [0.25, 0.5, 0.75].map(spreadAcross);
  }, shot.toString('base64'));

  for (const spread of spreads) {
    expect(spread, `row spreads: ${JSON.stringify(spreads)}`).toBeGreaterThan(20);
  }
});
