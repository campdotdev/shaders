import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { type CanvasPixels, readCanvasPixels, waitForShader } from './helpers';

const RIBBON = '/components/ribbon?visualTest=1';

async function loadRibbon(page: Page): Promise<void> {
  await page.goto(RIBBON);
  await page.locator('canvas').first().waitFor();
  await waitForShader(page);

  const backend = await page.evaluate(
    () => (window as unknown as { __shadersBackend?: string }).__shadersBackend,
  );

  expect(backend).toBe('webgl2');
}

test('Ribbon — default story', async ({ page }) => {
  await loadRibbon(page);
  await expect(page.locator('canvas').first()).toHaveScreenshot('ribbon-default.png');
});

function toLight(channel: number): number {
  const encoded = channel / 255;

  return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
}

function columnLight({ height, rgb }: CanvasPixels, x: number): number[] {
  return Array.from({ length: height }, (_, y) => {
    const [red, green, blue] = rgb(x, y);

    return (toLight(red) + toLight(green) + toLight(blue)) / 3;
  });
}

const LIT = 0.05;

const GAP = 0.4;

function countStrands(column: number[]): number {
  let count = 0;
  let lastPeak = -1;
  let lowestSince = Number.POSITIVE_INFINITY;

  for (let y = 1; y < column.length - 1; y += 1) {
    const light = column[y]!;
    const isPeak = light >= column[y - 1]! && light > column[y + 1]! && light > LIT;

    if (isPeak) {
      if (lastPeak < 0 || lowestSince < GAP * Math.min(lastPeak, light)) {
        count += 1;
        lastPeak = light;
        lowestSince = Number.POSITIVE_INFINITY;
      } else if (light > lastPeak) {
        lastPeak = light;
      }
    }
    if (lastPeak >= 0) lowestSince = Math.min(lowestSince, light);
  }

  return count;
}

test('Ribbon — dark gaps separate the strands', async ({ page }) => {
  await loadRibbon(page);

  const pixels = await readCanvasPixels(page);
  const counts = Array.from({ length: pixels.width }, (_, x) =>
    countStrands(columnLight(pixels, x)),
  );

  expect(Math.max(...counts), 'most strands one column crosses').toBeGreaterThanOrEqual(8);
});

const BURNT_OUT = 0.9;

test('Ribbon — the knots burn brighter than the rest', async ({ page }) => {
  await loadRibbon(page);

  const { width, height, rgb } = await readCanvasPixels(page);
  const burntOut = Array.from({ length: width }, (_, x) => {
    let count = 0;

    for (let y = 0; y < height; y += 1) {
      if (Math.min(...rgb(x, y).map(toLight)) >= BURNT_OUT) count += 1;
    }

    return count;
  });
  const median = [...burntOut].sort((a, b) => a - b)[Math.floor(width / 2)]!;
  const tallest = Math.max(...burntOut);

  expect(tallest, 'the tallest burnt-out core, in pixels').toBeGreaterThanOrEqual(6);
  expect(tallest, 'tallest core against the median column').toBeGreaterThanOrEqual(median * 3);
});

async function switchToInk(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __shadersTestReady?: boolean }).__shadersTestReady = false;
  });
  await page.getByRole('combobox', { name: 'Mode', exact: true }).click();
  await page.getByRole('option', { name: 'Ink', exact: true }).click();
  await waitForShader(page);
}

test('Ribbon — ink over a light Source', async ({ page }) => {
  await loadRibbon(page);
  await switchToInk(page);
  await expect(page.locator('canvas').first()).toHaveScreenshot('ribbon-ink.png');
});

const EDGE_ROWS = 4;

test('Ribbon — ink draws its strands darker than the paper beneath', async ({ page }) => {
  await loadRibbon(page);
  await switchToInk(page);

  const pixels = await readCanvasPixels(page);
  const columns = Array.from({ length: pixels.width }, (_, x) =>
    columnLight(pixels, x).slice(EDGE_ROWS, -EDGE_ROWS),
  );
  const paper = columns.map((column) => column[0]!);
  const shares = columns.map((column, x) => Math.min(...column) / paper[x]!).sort((a, b) => a - b);
  const median = shares[Math.floor(shares.length / 2)]!;

  expect(Math.min(...paper), 'the paper is light in every column').toBeGreaterThan(0.6);
  expect(median, "the median column's darkest pixel, as a share of its paper").toBeLessThan(0.5);
});
