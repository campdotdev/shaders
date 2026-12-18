import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { readCanvasPixels, waitForShader } from './helpers';

test('PaletteMap — default story', async ({ page }) => {
  await page.goto('/components/palette-map?visualTest=1');
  await waitForShader(page);
  await expect(page.locator('canvas').first()).toHaveScreenshot('palette-map-default.png', {
    maxDiffPixelRatio: 0.05,
  });
});

const PROBE = '/dev/palette-map-probe?visualTest=1';
const SPACING = 8;
const PALETTE_SIZE = 6;
const DOT_OFFSETS = [
  [4, 4],
  [1, 1],
  [6, 6],
] as const;
const SAME_COLOR = 6;
const MIN_SCATTERED = 0.01;
const MIN_SCATTER_RATIO = 10;

type Rgb = readonly [number, number, number];

const sameColor = (first: Rgb, second: Rgb) =>
  first.every((channel, index) => Math.abs(channel - (second[index] ?? 0)) <= SAME_COLOR);

async function loadCells(page: Page, query: string): Promise<{ cells: number[][]; colors: Rgb[] }> {
  await page.goto(`${PROBE}${query}`);
  await page.locator('canvas').first().waitFor();
  await waitForShader(page);

  const { width, height, rgb } = await readCanvasPixels(page);
  const colors: Rgb[] = [];
  const cells: number[][] = [];

  for (let row = 0; (row + 1) * SPACING <= height; row += 1) {
    const line: number[] = [];

    for (let column = 0; (column + 1) * SPACING <= width; column += 1) {
      const samples = DOT_OFFSETS.map(([x, y]) => rgb(column * SPACING + x, row * SPACING + y));
      const [center] = samples;

      if (center === undefined || !samples.every((sample) => sameColor(sample, center))) {
        throw new Error(`The dot in row ${row}, column ${column} holds more than one color.`);
      }
      let index = colors.findIndex((color) => sameColor(color, center));

      if (index === -1) index = colors.push(center) - 1;
      line.push(index);
    }
    cells.push(line);
  }

  return { cells, colors };
}

function scatteredShare(cells: number[][]): number {
  let inner = 0;
  let scattered = 0;

  for (let row = 1; row < cells.length - 1; row += 1) {
    const line = cells[row];

    if (!line) continue;
    for (let column = 1; column < line.length - 1; column += 1) {
      const color = line[column];
      const neighbors = [
        cells[row - 1]?.[column],
        cells[row + 1]?.[column],
        line[column - 1],
        line[column + 1],
      ];

      inner += 1;
      if (neighbors.every((neighbor) => neighbor !== color)) scattered += 1;
    }
  }

  return scattered / inner;
}

test('PaletteMap — each LED dot shows exactly one palette color', async ({ page }) => {
  const { colors } = await loadCells(page, '');

  expect(colors.length).toBeLessThanOrEqual(PALETTE_SIZE);
});

test('PaletteMap — spread scatters cells across band edges', async ({ page }) => {
  const clean = scatteredShare((await loadCells(page, '&spread=0')).cells);
  const dithered = scatteredShare((await loadCells(page, '&spread=0.5')).cells);

  expect(dithered).toBeGreaterThan(MIN_SCATTERED);
  expect(dithered).toBeGreaterThan(clean * MIN_SCATTER_RATIO);
});
