import { expect, test } from './fixtures';
import { type CanvasPixels, changedPixels, readCanvasPixels, waitForShader } from './helpers';

function areaAt(dots: CanvasPixels, x: number, y: number) {
  let area = 0;

  for (let dy = -5; dy < 5; dy++) {
    for (let dx = -5; dx < 5; dx++) {
      if (dots.rgb(x + dx, y + dy)[0] > 180) area++;
    }
  }

  return area;
}

function dotAreas(fill: CanvasPixels, dots: CanvasPixels) {
  const valleys = { area: 0, count: 0 };
  const peaks = { area: 0, count: 0 };

  for (let row = -12; row <= 12; row++) {
    for (let column = -40; column <= 40; column++) {
      const x = Math.round(fill.width / 2) + column * 11;
      const y = Math.round(fill.height / 2) + row * 11;
      const red = fill.rgb(x, y)[0];

      if (red >= 45 && red <= 190) continue;

      const region = red < 45 ? valleys : peaks;

      region.count++;
      region.area += areaAt(dots, x, y);
    }
  }

  expect(peaks.count).toBeGreaterThan(50);
  expect(valleys.count).toBeGreaterThan(50);

  return { peaks: peaks.area / peaks.count, valleys: valleys.area / valleys.count };
}

test('Ridges sizes dots from the same field that colors Fill, in both directions', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });

  await page.goto('/dev/ridges?view=fill&visualTest=1&phaseTime=1.625');
  await waitForShader(page);
  const fill = await readCanvasPixels(page);

  await button('Dot Field').click();
  await expect
    .poll(async () => {
      const { peaks, valleys } = dotAreas(fill, await readCanvasPixels(page));

      return peaks - valleys;
    })
    .toBeGreaterThan(20);

  await page.getByRole('slider', { name: 'Valley size' }).press('End');
  await page.getByRole('slider', { name: 'Peak size' }).press('Home');
  await expect(page.locator('pre code')).toContainText('folds.remap(10, 0)');
  await expect
    .poll(async () => {
      const { peaks, valleys } = dotAreas(fill, await readCanvasPixels(page));

      return valleys - peaks;
    })
    .toBeGreaterThan(25);
});

test('Ridges keeps the phase when dots rejoin and paused scale edits reset', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const canvas = page.locator('canvas').first();
  const diff = async (before: Buffer) => changedPixels(page, before, await canvas.screenshot());

  await page.goto('/dev/ridges');
  await expect(canvas).toBeVisible();
  const first = await canvas.screenshot();

  await expect.poll(() => diff(first)).toBeGreaterThan(10000);
  await button('Pause').click();
  const paused = await canvas.screenshot();

  await button('Fill').click();
  await expect.poll(() => diff(paused)).toBeGreaterThan(1000);
  await button('Together').click();
  await expect.poll(() => diff(paused)).toBe(0);
  await page.getByRole('slider', { name: 'Scale' }).press('End');
  await expect.poll(() => diff(paused)).toBeGreaterThan(10000);
  await expect(page.locator('pre code')).toContainText('scale: 3, waviness: 0.65, speed: 2');
  await button('Reset').click();
  await expect.poll(() => diff(paused)).toBe(0);
  await button('Resume').click();
  await expect.poll(() => diff(paused)).toBeGreaterThan(10000);
});

test('zero diameter leaves the ridge fill unchanged at pixel-aligned dot centers', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1001, height: 720 });
  await page.goto('/dev/ridges?view=fill&visualTest=1');
  await waitForShader(page);
  const canvas = page.locator('canvas').first();
  const fill = await canvas.screenshot();
  const difference = async () => changedPixels(page, fill, await canvas.screenshot());

  await page.getByRole('button', { name: 'Together' }).click();
  await expect.poll(difference).toBeGreaterThan(1000);
  await page.getByRole('slider', { name: 'Valley size' }).press('Home');
  await page.getByRole('slider', { name: 'Peak size' }).press('Home');
  await expect(page.locator('pre code')).toContainText('folds.remap(0, 0)');
  await expect.poll(difference).toBe(0);
});
