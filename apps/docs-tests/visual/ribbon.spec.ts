import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { type CanvasPixels, readCanvasPixels, waitForShader } from './helpers';

// The Ribbon on its component page, at the page's defaults, with the Bloom
// the demo stacks above it in glow mode. Its strands are
// a mesh drawn in a pre-pass, and the Source's quad turns their summed
// colored light into light in glow mode and into ink in ink mode. Headless
// Chromium runs the WebGL2 fallback, so this is the check that the pre-pass
// draws there.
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

// A pixel whose weakest channel is this bright, as light, has burnt out to
// white.
const BURNT_OUT = 0.9;

// Where the twist turns the ribbon edge-on, its strands pile into a knot.
// A lone strand keeps its stripe's color, which is strong in one or two
// channels and weak in the rest. A knot burns out to white, where all three
// channels reach the display's limit. So a pixel's weakest channel shows a
// knot in either of the default stripe colors.
//
// The demo stacks Bloom above the Ribbon, and the glow lifts a thin line of
// the near strands to white along most of the ribbon. A knot's white core
// is many pixels tall, so each column's count of burnt-out pixels is
// measured here. On macOS the tallest core was 12 pixels against a median
// column of 1.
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

// ---- Ink mode

/**
 * Switches the demo to ink and waits for its new held frame. The demo puts
 * a sheet of off-white paper, a LinearGradient, under the Ribbon in ink
 * mode, and remounts its pause on the mode, so the ready flag goes up again
 * once the ink frame is held.
 */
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

// The canvas's outermost rows can hold the page's edge, not the scene, so
// the ink check leaves this many rows out at the top and the bottom.
const EDGE_ROWS = 4;

// Ink covers what is beneath it, where glow adds light to it. Over paper,
// added light would leave every pixel as light as the paper or lighter, and
// the ribbon would vanish. So in each column of pixels the darkest pixel, a
// strand, is compared with a pixel of bare paper near the top. A baseline
// regenerated from a build whose ink mode emitted light would pass its own
// screenshot and fail here. On macOS the paper's light was 0.89 or more,
// and the darkest pixel was 0.12 to 0.39 of its paper, 0.19 in the median
// column.
test('Ribbon — ink draws its strands darker than the paper beneath', async ({ page }) => {
  await loadRibbon(page);
  await switchToInk(page);

  const pixels = await readCanvasPixels(page);
  const columns = Array.from({ length: pixels.width }, (_, x) =>
    columnLight(pixels, x).slice(EDGE_ROWS, -EDGE_ROWS),
  );
  const paper = columns.map((column) => column[0]!);
  // Each column's darkest pixel as a share of its paper, sorted.
  const shares = columns.map((column, x) => Math.min(...column) / paper[x]!).sort((a, b) => a - b);
  const median = shares[Math.floor(shares.length / 2)]!;

  expect(Math.min(...paper), 'the paper is light in every column').toBeGreaterThan(0.6);
  expect(median, "the median column's darkest pixel, as a share of its paper").toBeLessThan(0.5);
});
