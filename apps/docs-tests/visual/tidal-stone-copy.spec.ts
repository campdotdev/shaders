import { expect, test } from './fixtures';
import { changedPixels, waitForShader } from './helpers';

test('Tidal Stone copies the current controls and resets to the selected preset', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const canvas = page.locator('canvas').first();
  const query = '?visualTest=1&phaseTime=6';

  await page.goto('/dev/tidal-stone' + query);
  await waitForShader(page);

  const reference = await canvas.screenshot();

  await page.goto('/dev/tidal-stone-copy' + query);
  await waitForShader(page);

  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const copy = async () => {
    const source = await page.locator('pre code').innerText();

    await button('Copy React').click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(source);

    return source;
  };

  const original = await copy();

  expect(await changedPixels(page, reference, await canvas.screenshot())).toBe(0);
  expect(original).toContain('waves({ frequency: 0.85');
  await button('Amber').click();

  const preset = await copy();

  await expect
    .poll(async () => changedPixels(page, reference, await canvas.screenshot()))
    .toBeGreaterThan(500);

  const amber = await canvas.screenshot();

  expect(preset).toContain('waves({ frequency: 1.4');
  expect(preset).toContain('tide.remap(0.001, 0.045)');
  await page.getByRole('slider', { name: 'Wave frequency' }).press('ArrowRight');
  await page.getByRole('slider', { name: 'Seam opening' }).press('ArrowLeft');
  await button('Rose').click();

  const edited = await copy();

  expect(edited).toContain('waves({ frequency: 1.45');
  expect(edited).toContain('tide.remap(0.001, 0.044)');
  expect(edited).toContain("'#ff5bc7']");
  await expect
    .poll(async () => changedPixels(page, amber, await canvas.screenshot()))
    .toBeGreaterThan(500);
  await button('Reset').click();
  expect(await copy()).toBe(preset);
  await expect.poll(async () => changedPixels(page, amber, await canvas.screenshot())).toBe(0);
  await button('Original').click();
  expect(await copy()).toBe(original);
});

test('pausing holds the wave while edits redraw the seams and keep their speed in the copy', async ({
  page,
}) => {
  await page.goto('/dev/tidal-stone-copy');
  const canvas = page.locator('canvas').first();

  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('slider', { name: 'Seam opening' }).press('Home');

  const closed = await canvas.screenshot();

  await page.getByRole('slider', { name: 'Seam opening' }).press('End');
  await expect
    .poll(async () => changedPixels(page, closed, await canvas.screenshot()))
    .toBeGreaterThan(500);

  const held = await canvas.screenshot();

  expect(await changedPixels(page, held, await canvas.screenshot())).toBe(0);
  await expect(page.locator('pre code')).toContainText('speed: 0.15');
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect
    .poll(async () => changedPixels(page, held, await canvas.screenshot()))
    .toBeGreaterThan(500);
});
