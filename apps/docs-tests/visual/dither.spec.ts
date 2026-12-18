import { expect, test } from './fixtures';
import { waitForShader } from './helpers';

test('Dither — default story', async ({ page }) => {
  await page.goto('/components/dither?visualTest=1');
  await waitForShader(page);
  await expect(page.locator('canvas').first()).toHaveScreenshot('dither-default.png', {
    maxDiffPixelRatio: 0.05,
  });
});
