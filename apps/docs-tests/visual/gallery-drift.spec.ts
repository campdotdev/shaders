import { expect, test } from './fixtures';
import { waitForShader } from './helpers';

// The page starts on Ember. The visual harness pauses motion, so Swells
// skips the intro and shows the finished surface as in the Gallery poster.
// Grain can drift across SwiftShader builds, as in grain.spec.ts.
const MAX_DIFF_PIXEL_RATIO = 0.05;

test('Drift composition — every preset, on WebGL2', async ({ page }) => {
  await page.goto('/gallery/drift?visualTest=1');
  await waitForShader(page);

  const backend = await page.evaluate(
    () => (window as unknown as { __shadersBackend?: string }).__shadersBackend,
  );

  expect(backend).toBe('webgl2');

  const canvas = page.locator('[data-shader-demo] canvas');
  const picker = page.getByRole('combobox', { name: 'Preset' });

  await expect(picker).toContainText('Ember');
  await expect(canvas).toHaveScreenshot('gallery-drift-ember.png', {
    maxDiffPixelRatio: MAX_DIFF_PIXEL_RATIO,
  });

  for (const preset of ['Dusk', 'White sands', 'Silk']) {
    // Each preset remounts VisualTestPause. Wait for its own ready signal.
    await page.evaluate(() => {
      (window as unknown as { __shadersTestReady?: boolean }).__shadersTestReady = false;
    });
    await picker.click();
    await page.getByRole('option', { name: preset, exact: true }).click();
    await waitForShader(page);

    const slug = preset.toLowerCase().replaceAll(' ', '-');

    await expect(canvas).toHaveScreenshot(`gallery-drift-${slug}.png`, {
      maxDiffPixelRatio: MAX_DIFF_PIXEL_RATIO,
    });
  }
});
