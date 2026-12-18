import { expect, test } from './fixtures';
import { waitForShader } from './helpers';

const PRESETS = ['Sea glass', 'Ember', 'Graphite'];

const fileName = (preset: string) =>
  preset
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 0)
    .join('-');

const MAX_DIFF_PIXEL_RATIO = 0.05;

test('Reeded glass composition — every preset, on WebGL2', async ({ page }) => {
  await page.goto('/gallery/reeded-glass?visualTest=1');
  await waitForShader(page);

  const backend = await page.evaluate(
    () => (window as unknown as { __shadersBackend?: string }).__shadersBackend,
  );

  expect(backend).toBe('webgl2');

  const canvas = page.locator('[data-shader-demo] canvas');

  await expect(canvas).toHaveScreenshot('gallery-reeded-glass-dusk.png', {
    maxDiffPixelRatio: MAX_DIFF_PIXEL_RATIO,
  });

  for (const preset of PRESETS) {
    await page.evaluate(() => {
      (window as unknown as { __shadersTestReady?: boolean }).__shadersTestReady = false;
    });
    await page.getByRole('combobox', { name: 'Preset' }).click();
    await page.getByRole('option', { name: preset }).click();
    await waitForShader(page);

    await expect(canvas).toHaveScreenshot(`gallery-reeded-glass-${fileName(preset)}.png`, {
      maxDiffPixelRatio: MAX_DIFF_PIXEL_RATIO,
    });
  }
});
