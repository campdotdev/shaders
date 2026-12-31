import { expect, test } from './fixtures';
import { changedPixels, waitForShader } from './helpers';

test('Voronoi swaps its built-in halo for a tunable rim without changing phase', async ({
  page,
}) => {
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const slider = (name: string) => page.getByRole('slider', { name });
  const source = page.locator('pre code');
  const difference = async (before: Buffer) =>
    changedPixels(page, before, await canvas.screenshot());

  await page.goto('/dev/lines/edge');
  await expect(canvas).toBeVisible();
  await button('Pause').click();
  const lit = await canvas.screenshot();

  await slider('Intensity').press('Home');
  await expect(source).toContainText('intensity: 0');
  await expect(source).toContainText('speed={0.35}');
  await expect.poll(() => difference(lit)).toBeGreaterThan(1000);
  const unlit = await canvas.screenshot();

  await button('Reset').click();
  await expect.poll(() => difference(lit)).toBe(0);
  await slider('Width (px)').press('Home');
  await expect.poll(() => difference(unlit)).toBe(0);

  await button('Built-in').click();
  await expect(source).not.toContainText('edgeGlow');
  await expect.poll(() => difference(unlit)).toBeGreaterThan(1000);
  await button('Voronoi').click();
  await expect.poll(() => difference(unlit)).toBe(0);
  await button('Reset').click();
  await expect.poll(() => difference(lit)).toBe(0);
  await button('Resume').click();
  await expect.poll(() => difference(lit), { timeout: 20_000 }).toBeGreaterThan(1000);
});

test('Together copies one rim and keeps the cell and line controls in sync', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/dev/lines/edge?view=together&visualTest=1&phaseTime=1.625');
  await waitForShader(page);

  const canvas = page.locator('canvas').first();
  const source = page.locator('pre code');
  const before = await canvas.screenshot();
  const difference = async () => changedPixels(page, before, await canvas.screenshot());

  await page.getByRole('slider', { name: 'Width (px)' }).press('End');
  await expect.poll(difference).toBeGreaterThan(1000);
  await page.getByRole('button', { name: 'Copy React' }).click();
  const edited = await source.innerText();

  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(edited);
  expect(edited.match(/const rim = edgeGlow\(/g)).toHaveLength(1);
  expect(edited.match(/edge=\{rim\}/g)).toHaveLength(2);
  expect(edited).toContain('width: 8');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect.poll(difference).toBe(0);
});

test('paused Lines clear the cells when leaving Together', async ({ page }) => {
  await page.goto('/dev/lines/edge?view=lines');
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });

  await expect(canvas).toBeVisible();
  await button('Pause').click();
  const bare = await canvas.screenshot();
  const difference = async () => changedPixels(page, bare, await canvas.screenshot());

  await button('Together').click();
  await expect.poll(difference).toBeGreaterThan(1000);
  await button('Lines').click();
  await expect.poll(difference).toBe(0);
});
