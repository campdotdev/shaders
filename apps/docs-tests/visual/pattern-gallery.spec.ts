import { expect, test } from './fixtures';
import { changedPixels, waitForShader } from './helpers';

test('Gallery edits, copies and resets a nested wave in the selected preset', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/dev/pattern-gallery?scene=tidal-stone&visualTest=1&phaseTime=1.625');
  await waitForShader(page);
  await page.getByRole('combobox', { name: 'Preset' }).click();
  await page.getByRole('option', { name: 'Amber' }).click();
  const canvas = page.locator('canvas').first();
  const source = page.locator('pre code');
  const frequency = page.getByRole('slider', { name: 'Wave frequency' });

  await expect(source).toContainText('frequency: 1.4');
  await waitForShader(page);
  const amber = await canvas.screenshot();
  const diff = async () => changedPixels(page, amber, await canvas.screenshot());

  await frequency.press('End');
  await expect(source).toContainText('frequency: 4');
  await expect.poll(diff).toBeGreaterThan(1000);
  await page.getByRole('button', { name: 'Copy React' }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(await source.innerText());
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(source).toContainText('frequency: 1.4');
  await expect.poll(diff).toBe(0);
});
