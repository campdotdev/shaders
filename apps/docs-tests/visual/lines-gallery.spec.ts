import { expect, test } from './fixtures';
import { changedPixels, waitForShader } from './helpers';

test('the Gallery stack matches both approved looks and copies the edited preset', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const slider = (name: string) => page.getByRole('slider', { name });
  const query = 'visualTest=1&phaseTime=1.625';
  const reference = async (look: string) => {
    await page.goto(`/dev/lines/compare?look=${look}&${query}`);
    await waitForShader(page);

    return canvas.screenshot();
  };
  const difference = async (frame: Buffer) => changedPixels(page, frame, await canvas.screenshot());
  const copy = async () => {
    const source = await page.locator('pre code').innerText();

    await button('Copy React').click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(source);

    return source;
  };

  const edge = await reference('edge');
  const both = await reference('both');

  await page.goto(`/dev/lines/gallery?${query}`);
  await waitForShader(page);
  await expect.poll(() => difference(edge)).toBe(0);
  const original = await copy();

  expect(original).not.toContain('Bloom');
  await button('Halo').click();
  await expect.poll(() => difference(both)).toBe(0);
  expect(await copy()).toContain('<Bloom strength={0.05}');
  await slider('Bloom strength').press('Home');
  await expect.poll(() => difference(edge)).toBe(0);
  expect(await copy()).toBe(original);

  await button('Ember').click();
  await expect.poll(() => difference(both)).toBeGreaterThan(1000);
  const ember = await copy();
  const warm = await canvas.screenshot();

  await slider('Path frequency').press('ArrowRight');
  await slider('Line width').press('ArrowLeft');
  await slider('Edge intensity').press('Home');
  const edited = await copy();

  expect(edited).toContain('waves({ frequency: 1.6');
  expect(edited).toContain('width={0.04}');
  expect(edited).toContain('intensity: 0');
  await expect.poll(() => difference(warm)).toBeGreaterThan(1000);
  await button('Reset').click();
  expect(await copy()).toBe(ember);
  await expect.poll(() => difference(warm)).toBe(0);
});

test('pausing the Gallery keeps the phase during edits and the speed in the copy', async ({
  page,
}) => {
  await page.goto('/dev/lines/gallery');
  const canvas = page.locator('canvas').first();

  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  const held = await canvas.screenshot();
  const difference = async () => changedPixels(page, held, await canvas.screenshot());

  await page.getByRole('slider', { name: 'Path frequency' }).press('End');
  await expect.poll(difference).toBeGreaterThan(1000);
  await expect(page.locator('pre code')).toContainText('speed: 0.5');
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect.poll(difference).toBe(0);
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(difference).toBeGreaterThan(500);
});

test('Noise changes only the Gallery path and resets to the same frame', async ({ page }) => {
  const phase = 'visualTest=1&phaseTime=1.625';
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const code = page.locator('pre code');

  await page.goto(`/dev/lines?path=noise&glow=1&${phase}`);
  await waitForShader(page);
  const reference = await canvas.screenshot({ style: 'main { --black: black; }' });
  const difference = async () => changedPixels(page, reference, await canvas.screenshot());

  await page.goto(`/dev/lines/gallery?path=noise&${phase}`);
  await waitForShader(page);
  await expect.poll(difference).toBe(0);
  const original = await code.innerText();

  await page.getByRole('slider', { name: 'Path frequency' }).press('End');
  await expect(code).toContainText('frequency: 4');
  await expect.poll(difference).toBeGreaterThan(1000);
  await button('Reset').click();
  await expect(code).toHaveText(original);
  await expect.poll(difference).toBe(0);

  await button('Glacier').click();
  await expect(code).toContainText('waves(');
  await expect.poll(difference).toBeGreaterThan(1000);
  await button('Noise').click();
  await expect(code).toHaveText(original);
  await expect.poll(difference).toBe(0);
});
