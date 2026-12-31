import { expect, test } from './fixtures';
import { type CanvasPixels, changedPixels, readCanvasPixels, waitForShader } from './helpers';

function dotArea(dots: CanvasPixels, x: number, y: number) {
  let area = 0;

  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      if (dots.rgb(x + dx, y + dy)[1] > 128) area++;
    }
  }

  return area;
}

test('the same fold sets ink and diameter at each grid center', async ({ page }) => {
  const frame = async (view: string) => {
    await page.goto(`/dev/halftone-fabric?view=${view}&visualTest=1&phaseTime=1.625`);
    await waitForShader(page);

    return readCanvasPixels(page);
  };

  const size = await frame('size');
  const ink = await frame('color');
  const both = await frame('both');
  let bright = 0;
  let dark = 0;

  for (let row = -15; row <= 15; row++) {
    for (let column = -50; column <= 50; column++) {
      const x = Math.floor(size.width / 2) + column * 7;
      const y = Math.floor(size.height / 2) + row * 7;
      const green = ink.rgb(x, y)[1];

      if (green > 200) {
        expect(dotArea(size, x, y)).toBeGreaterThan(11);
        expect(both.rgb(x, y)).toEqual(ink.rgb(x, y));
        bright++;
      } else if (green < 45) {
        expect(dotArea(size, x, y)).toBeLessThan(9);
        dark++;
      }
    }
  }

  expect(bright).toBeGreaterThan(100);
  expect(dark).toBeGreaterThan(100);
});

test('isolating size and ink keeps a paused fold in place and copies only the active mapping', async ({
  page,
}) => {
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const code = page.locator('pre code');

  await page.goto('/dev/halftone-fabric');
  await canvas.waitFor();
  await button('Pause').click();
  const original = await canvas.screenshot();

  await button('Size only').click();
  await expect(code).not.toContainText('.palette(');
  await expect(code).toContainText('fabric.remap(0, 7)');
  await button('Color only').click();
  await expect(code).not.toContainText('.remap(');
  await expect(code).toContainText('fabric.palette(');
  await button('Together').click();
  await expect.poll(async () => changedPixels(page, original, await canvas.screenshot())).toBe(0);
  await button('Ember').click();
  await expect
    .poll(async () => changedPixels(page, original, await canvas.screenshot()))
    .toBeGreaterThan(10000);
  await page.getByRole('slider', { name: 'Spacing' }).press('End');
  await expect(code).toContainText('fabric.remap(0, 16)');
  await expect(code).toContainText('spacing={16}');
  await button('Reset').click();
  await expect.poll(async () => changedPixels(page, original, await canvas.screenshot())).toBe(0);
});
