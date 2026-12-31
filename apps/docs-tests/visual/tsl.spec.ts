import { expect, test } from './fixtures';
import { changedPixels, waitForShader } from './helpers';

test('a custom TSL material samples the same ridges as Fill at the supplied phase', async ({
  page,
}) => {
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const diff = async (frame: Buffer) => changedPixels(page, frame, await canvas.screenshot());
  const reference = async (phase: number) => {
    await page.goto(`/dev/tsl?view=fill&visualTest=1&phaseTime=${phase}`);
    await waitForShader(page);
    const fill = await canvas.screenshot();

    await page.goto(`/dev/tsl?view=plain&visualTest=1&phaseTime=${phase}`);
    await waitForShader(page);
    await expect(page.locator('pre code')).toContainText('plain = true');
    await expect.poll(() => diff(fill)).toBe(0);
    await button('Ripple glass').click();
    await expect.poll(() => diff(fill)).toBeGreaterThan(10000);
    await button('Plain TSL').click();
    await expect.poll(() => diff(fill)).toBe(0);

    return fill;
  };

  const first = await reference(0);
  const later = await reference(4.75);

  expect(await changedPixels(page, first, later)).toBeGreaterThan(10000);
});

test('ripple glass edits a paused material and copies the current hook', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/dev/tsl');
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const diff = async (frame: Buffer) => changedPixels(page, frame, await canvas.screenshot());

  await expect(canvas).toBeVisible();
  const first = await canvas.screenshot();

  await expect.poll(() => diff(first)).toBeGreaterThan(1000);
  await button('Pause').click();
  await expect(button('Resume')).toBeVisible();
  const held = await canvas.screenshot();

  await page.getByRole('slider', { name: 'Refraction' }).press('End');
  await expect.poll(() => diff(held)).toBeGreaterThan(1000);
  await button('Copy React').click();
  const source = await page.locator('pre code').innerText();

  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(source);
  expect(source).toContain('bend: 0.12');
  expect(source).toContain('samplePattern(lens');
  expect(source).toContain('useShaderMaterial(build)');
  expect(source).not.toMatch(/\.\/candidate|@\/|packages\/shaders/);
  await button('Reset').click();
  await expect.poll(() => diff(held)).toBe(0);
  await button('Resume').click();
  await expect.poll(() => diff(held)).toBeGreaterThan(1000);
});
