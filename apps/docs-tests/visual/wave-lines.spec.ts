import { expect, test } from './fixtures';
import { type CanvasPixels, readCanvasPixels, waitForShader } from './helpers';

test('WaveLines — default story', async ({ page }) => {
  await page.goto('/components/wave-lines?visualTest=1');
  await waitForShader(page);
  await expect(page.locator('canvas').first()).toHaveScreenshot('wave-lines-default.png');
});

function dotArea({ rgb }: CanvasPixels, x: number, y: number) {
  const lit = (dx: number, dy: number) => rgb(x + dx, y + dy)[2] > 80;
  let area = 0;

  for (let dy = -5; dy < 5; dy++) {
    for (let dx = -5; dx < 5; dx++) {
      if (!lit(dx, dy)) continue;
      area++;
      expect(lit(-dx - 1, dy)).toBe(true);
      expect(lit(dx, -dy - 1)).toBe(true);
      expect(lit(dy, dx)).toBe(true);
    }
  }

  return area;
}

test('Dot Field — the wave changes diameter at fixed mark centers', async ({ page }) => {
  for (const [phase, row, nextRow] of [
    [0, 0, 8],
    [Math.PI / 2, -8, 0],
  ] as const) {
    await page.goto(`/dev/wave-curve?view=dots&visualTest=1&phaseTime=${phase}`);
    await waitForShader(page);
    const pixels = await readCanvasPixels(page);
    const x = pixels.width / 2;
    const y = pixels.height / 2;
    const center = y + row * 10;
    const largest = dotArea(pixels, x, center);
    const middle = dotArea(pixels, x, center + 40);
    const smallest = dotArea(pixels, x, center + 80);

    expect(largest).toBeGreaterThanOrEqual(44);
    expect(largest).toBeLessThanOrEqual(64);
    expect(middle).toBeGreaterThan(8);
    expect(middle).toBeLessThan(28);
    expect(smallest).toBeGreaterThan(0);
    expect(smallest).toBeLessThanOrEqual(4);
    expect(dotArea(pixels, x + 70, y + nextRow * 10)).toBeGreaterThanOrEqual(44);
  }
});

test('Boundary — blue meets cyan at the largest dots as the wave moves', async ({ page }) => {
  for (const [phase, heights] of [
    [0, [0.3, 0.5, 0.7]],
    [Math.PI / 2, [0.5, 0.3, 0.5]],
  ] as const) {
    const timing = `visualTest=1&phaseTime=${phase}`;

    await page.goto(`/dev/wave-curve?view=boundary&${timing}`);
    await waitForShader(page);
    const surface = await readCanvasPixels(page);

    await page.goto(`/dev/wave-curve?view=dots&${timing}`);
    await waitForShader(page);
    const dots = await readCanvasPixels(page);

    const quarterCycle = surface.width / 16;

    for (const [index, height] of heights.entries()) {
      const x = surface.width / 2 + (index - 1) * quarterCycle;
      const column = Array.from({ length: surface.height }, (_, y) => surface.rgb(x, y));
      const edge = column.findIndex(([, green]) => green > 160);

      expect(Math.abs(edge - height * surface.height)).toBeLessThanOrEqual(2);
      expect(column.every(([, , blue]) => blue > 230)).toBe(true);
      expect(column.slice(0, edge - 2).every(([, green]) => green < 115)).toBe(true);
      expect(column.slice(edge + 2).every(([, green]) => green > 215)).toBe(true);

      const center = dots.height / 2;
      const nearestRow = center + Math.round((edge - center) / 10) * 10;

      expect(dotArea(dots, x, nearestRow)).toBeGreaterThanOrEqual(44);
    }
  }
});

test('Dot Field — the guide follows the largest dots at both turns', async ({ page }) => {
  await page.goto('/dev/wave-curve?view=dots&guide&visualTest=1');
  await waitForShader(page);
  const { width, height, rgb } = await readCanvasPixels(page);

  for (const side of [-1, 1]) {
    const x = Math.floor(width / 2 + side * (width / 16));
    const y = Math.floor(height * (0.5 + side * 0.2));
    const [, green, blue] = rgb(x, y);

    expect(green).toBeGreaterThan(140);
    expect(blue).toBeLessThan(100);
  }
});

test('Wave Lines — the isolated curve repeats four times and moves with the phase', async ({
  page,
}) => {
  for (const [phase, heights] of [
    [0, [0.5, 0.7, 0.5, 0.3]],
    [Math.PI / 2, [0.3, 0.5, 0.7, 0.5]],
  ] as const) {
    await page.goto(`/dev/wave-curve?view=curve&visualTest=1&phaseTime=${phase}`);
    await waitForShader(page);
    const { width, height, rgb } = await readCanvasPixels(page);

    const rows = Array.from({ length: height }, (_, y) => y);

    for (let cycle = 0; cycle < 4; cycle++) {
      for (const [quarter, expectedY] of heights.entries()) {
        const x = Math.floor(((cycle + quarter / 4) * width) / 4);
        const lit = rows.filter((y) => rgb(x, y)[2] > 128);

        expect(lit.length).toBeGreaterThan(0);
        for (const y of lit) expect(Math.abs((y + 0.5) / height - expectedY)).toBeLessThan(0.015);
      }
    }
  }
});
