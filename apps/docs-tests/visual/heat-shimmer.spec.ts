import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { type CanvasPixels, changedPixels, readCanvasPixels, waitForShader } from './helpers';

test('HeatShimmer — default story', async ({ page }) => {
  await page.goto('/components/heat-shimmer?visualTest=1');
  await waitForShader(page);

  const backend = await page.evaluate(
    () => (window as unknown as { __shadersBackend?: string }).__shadersBackend,
  );

  expect(backend).toBe('webgl2');
  await expect(page.locator('canvas').first()).toHaveScreenshot('heat-shimmer-default.png');
});

const MIN_CHANGED_PIXELS = 50_000;

test('HeatShimmer — nonzero strength moves the photo', async ({ page }) => {
  const capture = async (query: string) => {
    await page.goto(`/dev/heat-shimmer-probe?visualTest=1${query}`);
    await page.locator('canvas').first().waitFor();
    await waitForShader(page);

    return page.locator('canvas').first().screenshot();
  };
  const still = await capture('&strength=0');
  const shimmering = await capture('');
  const changed = await changedPixels(page, still, shimmering);

  expect(changed).toBeGreaterThan(MIN_CHANGED_PIXELS);
});

async function probePixels(page: Page, query: string): Promise<CanvasPixels> {
  await page.goto(`/dev/heat-shimmer-probe?visualTest=1${query}`);
  await page.locator('canvas').first().waitFor();
  await waitForShader(page);

  return readCanvasPixels(page);
}

function rowChanged(before: CanvasPixels, after: CanvasPixels, y: number): number {
  let changed = 0;

  for (let x = 0; x < before.width; x++) {
    const [red, green, blue] = before.rgb(x, y);
    const [nextRed, nextGreen, nextBlue] = after.rgb(x, y);

    if (Math.abs(red - nextRed) + Math.abs(green - nextGreen) + Math.abs(blue - nextBlue) > 3) {
      changed++;
    }
  }

  return changed;
}

function pixelsChanged(before: CanvasPixels, after: CanvasPixels): number {
  let changed = 0;

  for (let y = 0; y < before.height; y++) changed += rowChanged(before, after, y);

  return changed;
}

test('HeatShimmer — the clock moves the photo', async ({ page }) => {
  const start = await probePixels(page, '&phaseTime=0');
  const later = await probePixels(page, '&phaseTime=2');

  expect(pixelsChanged(start, later)).toBeGreaterThan(MIN_CHANGED_PIXELS);
});

test('HeatShimmer — a speed of 0 holds the warp still', async ({ page }) => {
  const start = await probePixels(page, '&speed=0&phaseTime=0');
  const later = await probePixels(page, '&speed=0&phaseTime=2');

  expect(pixelsChanged(start, later)).toBe(0);
});

test('HeatShimmer — a strength of 0 matches the photo with no HeatShimmer', async ({ page }) => {
  const without = await probePixels(page, '&shimmer=none');
  const still = await probePixels(page, '&strength=0');

  expect(pixelsChanged(without, still)).toBe(0);
});

const BAND_HEIGHT = 0.3;

const EDGE_ROWS = 2;

for (const bandPosition of [0.5, 0.25]) {
  test(`HeatShimmer — a hard-edged band at ${bandPosition} wavers only its own rows`, async ({
    page,
  }) => {
    const without = await probePixels(page, '&shimmer=none');
    const banded = await probePixels(
      page,
      `&band=1&bandPosition=${bandPosition}&bandHeight=${BAND_HEIGHT}&bandFeather=0`,
    );
    const top = (bandPosition - BAND_HEIGHT / 2) * without.height;
    const bottom = (bandPosition + BAND_HEIGHT / 2) * without.height;
    const movedOutside: number[] = [];
    let insideRows = 0;
    let movedInsideRows = 0;

    for (let y = 0; y < without.height; y++) {
      const center = y + 0.5;

      if (center < top - EDGE_ROWS || center > bottom + EDGE_ROWS) {
        if (rowChanged(without, banded, y) > 0) movedOutside.push(y);
      } else if (center > top + EDGE_ROWS && center < bottom - EDGE_ROWS) {
        insideRows++;
        if (rowChanged(without, banded, y) > 0) movedInsideRows++;
      }
    }

    expect(movedOutside, 'rows outside the band that moved').toEqual([]);
    expect(movedInsideRows, 'rows inside the band that moved').toBeGreaterThan(insideRows * 0.9);
  });
}
