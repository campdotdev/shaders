import { expect, test } from './fixtures';
import { changedPixels, readCanvasPixels, waitForShader } from './helpers';

for (const pattern of ['fabric', 'ridges']) {
  test(`Backlight illuminates the moving ${pattern} surface`, async ({ page }) => {
    const frame = async (view: string, time: number) => {
      await page.goto(
        `/dev/illuminated-fabric?pattern=${pattern}&view=${view}&visualTest=1&phaseTime=${time}`,
      );
      await waitForShader(page);

      return readCanvasPixels(page);
    };

    const lit = await frame('lit', 0);
    const surface = await frame('surface', 0);
    const later = await frame('lit', 4.75);
    let illuminated = 0;
    let moving = 0;
    let samples = 0;

    for (let y = 10; y < lit.height - 10; y += 8) {
      for (let x = 10; x < lit.width - 10; x += 8) {
        const [red, green, blue] = lit.rgb(x, y);

        if (red > green + 30 && red > blue + 30 && green > surface.rgb(x, y)[1] + 10) illuminated++;
        if (Math.abs(red - later.rgb(x, y)[0]) > 20) moving++;
        samples++;
      }
    }

    expect(illuminated / samples).toBeGreaterThan(0.05);
    expect(moving / samples).toBeGreaterThan(0.2);
  });
}

test('Paused fabric keeps its pose across views and tuning edits', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const canvas = page.locator('canvas').first();
  const diff = async (before: Buffer) => changedPixels(page, before, await canvas.screenshot());

  await page.goto('/dev/illuminated-fabric');
  await canvas.waitFor();
  const first = await canvas.screenshot();

  await expect.poll(() => diff(first)).toBeGreaterThan(10000);
  await button('Pause').click();
  const paused = await canvas.screenshot();

  await button('Folds').click();
  await expect.poll(() => diff(paused)).toBeGreaterThan(10000);
  await button('Illuminated').click();
  await expect.poll(() => diff(paused)).toBe(0);

  const light = page.getByRole('slider', { name: 'Backlight' });
  const brightness = await light.inputValue();

  await light.press('Home');
  await expect.poll(() => diff(paused)).toBeGreaterThan(10000);
  const unlit = await canvas.screenshot();

  await button('Surface').click();
  await expect.poll(() => diff(unlit)).toBe(0);
  await button('Illuminated').click();
  await light.fill(brightness);
  await expect.poll(() => diff(paused)).toBe(0);

  await page.getByText('Tuning (dev)').click();
  await page.getByRole('slider', { name: 'Fold density' }).press('End');
  await expect.poll(() => diff(paused)).toBeGreaterThan(10000);
  await button('Reset tuning').click();
  await expect.poll(() => diff(paused)).toBe(0);
  await button('Resume').click();
  await expect.poll(() => diff(paused)).toBeGreaterThan(10000);
});

test('Ridges and fabric share backlight and keep the same phase on a paused swap', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const canvas = page.locator('canvas').first();
  const diff = async (before: Buffer) => changedPixels(page, before, await canvas.screenshot());

  await page.goto('/dev/illuminated-fabric?pattern=ridges');
  await canvas.waitFor();
  await expect(button('Ridges')).toHaveAttribute('aria-pressed', 'true');
  const first = await canvas.screenshot();

  await expect.poll(() => diff(first)).toBeGreaterThan(10000);
  await button('Pause').click();
  const ridges = await canvas.screenshot();

  await page.getByRole('slider', { name: 'Scale' }).press('End');
  await expect.poll(() => diff(ridges)).toBeGreaterThan(10000);
  const scaled = await canvas.screenshot();

  await button('Fabric').click();
  await expect.poll(() => diff(scaled)).toBeGreaterThan(10000);
  await button('Ridges').click();
  await expect.poll(() => diff(scaled)).toBe(0);

  await page.getByRole('slider', { name: 'Backlight' }).press('Home');
  await expect.poll(() => diff(scaled)).toBeGreaterThan(10000);
  const unlit = await canvas.screenshot();

  await button('Surface').click();
  await expect.poll(() => diff(unlit)).toBe(0);
  await button('Illuminated').click();
  await button('Fabric').click();
  await expect(page.getByRole('slider', { name: 'Backlight' })).toHaveValue('0');
});

test('Copy React keeps the selected light independent of the surface and playback', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const code = page.locator('pre code');
  const canvas = page.locator('canvas').first();

  await page.goto('/dev/illuminated-fabric');
  await canvas.waitFor();
  await expect(code).toContainText('pattern.illuminate(glow)');
  const original = await code.innerText();

  await button('Pause').click();
  await expect(code).toHaveText(original);
  const warm = await canvas.screenshot();

  await button('Ice').click();
  await expect
    .poll(async () => changedPixels(page, warm, await canvas.screenshot()))
    .toBeGreaterThan(10000);
  await page.getByRole('slider', { name: 'Backlight' }).press('End');
  const ice = await code.innerText();
  const declaration = ice.split('\n').find((line) => line.startsWith('const glow ='));

  expect(declaration).toContain('intensity: 2');
  expect(declaration).toContain('#00b2f6');
  await button('Ridges').click();
  await expect(code).toContainText('const pattern = ridges(');
  await expect(code).toContainText(declaration!);
  await button('Surface').click();
  await expect(code).toContainText('intensity: 0');
  await button('Illuminated').click();
  await button('Fabric').click();
  await expect(code).toHaveText(ice);
});
