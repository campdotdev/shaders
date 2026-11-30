import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { type CanvasPixels, readCanvasPixels, waitForShader } from './helpers';

// The Ribbon (SHA-333) on its component page, at the page's defaults. Its
// strands are a mesh drawn in a pre-pass, and the Source's quad turns their
// summed energy into light. Headless Chromium runs the WebGL2 fallback, so
// this is the check that the pre-pass draws there.
const RIBBON = '/components/ribbon?visualTest=1';

/**
 * Loads the Ribbon page, waits for its held frame, and checks that it drew
 * on the WebGL2 fallback. A runner that gains WebGPU then fails here, and
 * can't drop the fallback's coverage unnoticed.
 */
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

/**
 * One channel of a screenshot as light, from 0 to 1. A screenshot stores
 * each channel encoded for the display, which squeezes bright values
 * together, so a strand twice as bright in light is well under twice the
 * stored number. This undoes the sRGB encoding.
 */
function toLight(channel: number): number {
  const encoded = channel / 255;

  return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
}

/** One column of the canvas, top to bottom: each pixel's light, averaged over its three channels. */
function columnLight({ height, rgb }: CanvasPixels, x: number): number[] {
  return Array.from({ length: height }, (_, y) => {
    const [red, green, blue] = rgb(x, y);

    return (toLight(red) + toLight(green) + toLight(blue)) / 3;
  });
}

// A peak dimmer than this is the backdrop, not a strand.
const LIT = 0.05;

// Between two strands that count as separate, the light falls below this
// share of the dimmer one.
const GAP = 0.4;

/**
 * How many separate strands a column crosses. A strand is a peak of light,
 * and it counts only when the light fell below GAP of it since the last
 * strand counted. Strands that blur into one band count once.
 */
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
        // A brighter crest of the strand already counted.
        lastPeak = light;
      }
    }
    if (lastPeak >= 0) lowestSince = Math.min(lowestSince, light);
  }

  return count;
}

// A regenerated baseline of a broken build would pass its own screenshot, so
// these two checks read what the canvas must show. A blank canvas fails
// both.

// The ribbon is strands, not a filled band: somewhere along it a column of
// pixels crosses at least 8 of them with dark between. On macOS the best
// column crossed 14, and 205 of the 560 columns crossed 8 or more. A ribbon
// whose strands merged into one glow would count 1 or 2.
test('Ribbon — dark gaps separate the strands', async ({ page }) => {
  await loadRibbon(page);

  const pixels = await readCanvasPixels(page);
  const counts = Array.from({ length: pixels.width }, (_, x) =>
    countStrands(columnLight(pixels, x)),
  );

  expect(Math.max(...counts), 'most strands one column crosses').toBeGreaterThanOrEqual(8);
});

// Where the twist turns the ribbon edge-on, its strands pile into a knot.
// The ribbon is violet, with little green. A lone strand keeps that color,
// and a knot burns out to white, so its green rises to the display's limit
// while red and blue, already near the limit, barely move. Green is the
// channel that shows a knot, and each column's brightest green is measured
// here. On macOS the knots reached 1 against a median column of 0.36. With
// the twist at 0 the ribbon has no knots, and its brightest column was 1.18
// times the median.
test('Ribbon — the knots burn brighter than the rest', async ({ page }) => {
  await loadRibbon(page);

  const { width, height, rgb } = await readCanvasPixels(page);
  const brightest = Array.from({ length: width }, (_, x) => {
    let green = 0;

    for (let y = 0; y < height; y += 1) green = Math.max(green, toLight(rgb(x, y)[1]));

    return green;
  });
  const median = [...brightest].sort((a, b) => a - b)[Math.floor(width / 2)]!;

  expect(median, 'the median column is lit').toBeGreaterThan(0.1);
  expect(Math.max(...brightest), 'brightest column against the median').toBeGreaterThanOrEqual(
    median * 2,
  );
});
