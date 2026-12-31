import { expect, test } from './fixtures';
import { type CanvasPixels, changedPixels, readCanvasPixels, waitForShader } from './helpers';

function dotArea(frame: CanvasPixels, column: number, row: number) {
  const cx = Math.round(frame.width / 2 + 11 * column);
  const cy = Math.round(frame.height / 2 + 11 * row);
  let area = 0;

  for (let y = cy - 5; y < cy + 5; y++) {
    for (let x = cx - 5; x < cx + 5; x++) {
      if (frame.rgb(x, y)[1] > 160) area++;
    }
  }

  return area;
}

test('the largest dots follow the fill boundary through half a cycle', async ({ page }) => {
  for (const phase of [0, Math.PI]) {
    await page.goto(`/dev/tide?visualTest=1&phaseTime=${phase}`);
    await waitForShader(page);

    const frame = await readCanvasPixels(page);
    const column = Math.round(frame.width / 44);
    const offset = Math.round(frame.height / 110);

    for (const side of [-1, 1]) {
      const row = phase === 0 ? side * offset : -side * offset;
      const x = Math.round(frame.width / 2 + side * column * 11 + 5);
      const y = Math.round(frame.height / 2 + row * 11);

      expect(frame.rgb(x, y - 9)[2]).toBeLessThan(100);
      expect(frame.rgb(x, y + 9)[2]).toBeGreaterThan(190);
      expect(dotArea(frame, side * column, row)).toBeGreaterThan(40);
      expect(dotArea(frame, side * column, -row)).toBeLessThan(10);
    }
  }
});

test('the fill boundary travels to the right', async ({ page }) => {
  await page.goto(`/dev/tide?view=fill&visualTest=1&phaseTime=${Math.PI / 2}`);
  await waitForShader(page);

  const { width, height, rgb } = await readCanvasPixels(page);
  const boundaryAt = (column: number) => {
    const x = Math.round(width * column);
    const rows = Array.from({ length: height }, (_, y) => rgb(x, y)[2]);

    return rows.findIndex((blue) => blue > 150) / height;
  };

  expect(Math.abs(boundaryAt(0.5) - 0.4)).toBeLessThan(0.02);
  expect(Math.abs(boundaryAt(0.75) - 0.5)).toBeLessThan(0.02);
});

test('a late consumer joins the paused wave and edits redraw both sources', async ({ page }) => {
  await page.goto('/dev/tide');
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const difference = async (before: Buffer) =>
    changedPixels(page, before, await canvas.screenshot());

  await expect(canvas).toBeVisible();
  const start = await canvas.screenshot();

  await expect.poll(() => difference(start)).toBeGreaterThan(15000);
  await button('Pause').click();
  const paused = await canvas.screenshot();

  for (const view of ['Fill', 'Dot Field']) {
    await button(view).click();
    await expect.poll(() => difference(paused)).toBeGreaterThan(1000);
    await button('Together').click();
    await expect.poll(() => difference(paused)).toBe(0);
  }

  await page.getByRole('slider', { name: 'Amplitude' }).press('Home');
  await page.getByRole('slider', { name: 'Band width' }).press('Home');
  await expect(page.locator('pre code')).toContainText('speed: 0.5');
  await expect.poll(async () => dotArea(await readCanvasPixels(page), 0, 1)).toBeLessThan(5);
  expect(dotArea(await readCanvasPixels(page), 0, 0)).toBeGreaterThan(40);
  await button('Reset').click();
  await expect.poll(() => difference(paused)).toBe(0);
  await button('Resume').click();
  await expect.poll(() => difference(paused)).toBeGreaterThan(1000);
});

test('Lines rejoins the moving boundary at the paused phase', async ({ page }) => {
  await page.goto('/dev/tide?view=lines');
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const difference = async (before: Buffer) =>
    changedPixels(page, before, await canvas.screenshot());

  await expect(button('With Lines')).toHaveAttribute('aria-pressed', 'true');
  const start = await canvas.screenshot();

  await expect.poll(() => difference(start)).toBeGreaterThan(15000);
  await button('Pause').click();
  const joined = await canvas.screenshot();

  await button('Together').click();
  await expect.poll(() => difference(joined)).toBeGreaterThan(1000);
  const hidden = await canvas.screenshot();

  await page.getByRole('slider', { name: 'Amplitude' }).press('Home');
  await expect.poll(() => difference(hidden)).toBeGreaterThan(1000);
  await button('Reset').click();
  await expect.poll(() => difference(hidden)).toBe(0);
  await button('With Lines').click();
  await expect.poll(() => difference(joined)).toBe(0);
  await button('Resume').click();
  await expect.poll(() => difference(joined)).toBeGreaterThan(15000);
});
