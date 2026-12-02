// The Ribbon's hover pulses (SHA-335) through pointer input and the real
// GPU, on a dev probe whose Ribbon holds still. The browser clock fixes the
// timing of every move, so a sweep lights the same strands on every run.
// These keep no baseline: each compares frames of one load with each other.
// Headless Chromium takes the WebGL2 fallback (ADR 0003), so this is also
// the check that the pulse loop in the vertex stage compiles there.
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { changedPixels, readCanvasPixels } from './helpers';

// A pulse is over one life after the cursor lets it go, plus the longest
// wait the stagger gives a strand: 2.5 s and 0.15 s. Add margin.
const PULSE_OVER_MS = 3200;

// ---- Controlled browser input
async function openProbe(page: Page, { hoverPulse = true, motionPolicy = 'auto' } = {}) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/dev/ribbon-pulse-probe');
  const canvas = page.locator('[data-pulse-probe] canvas').first();

  await canvas.waitFor();
  await expect(page.locator('[data-pulse-probe]')).toContainText(/ticks: [1-9]/);
  if (!hoverPulse) await page.getByLabel('Hover pulse').uncheck();
  await page.getByLabel('Motion policy').selectOption(motionPolicy);
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
  await page.clock.runFor(64);
  // The HTML monitor overlaps the canvas but is not part of the GPU output.
  await page.addStyleTag({ content: '[data-testid="shaders-monitor"] { visibility: hidden; }' });

  return canvas;
}

// A sweep along the ribbon's axis, the middle of the canvas, one move per
// 16 ms frame.
async function sweep(page: Page) {
  const box = await page.locator('[data-pulse-probe] canvas').first().boundingBox();

  if (!box) throw new Error('The probe canvas has no bounding box');
  for (let step = 0; step <= 20; step++) {
    await page.mouse.move(box.x + box.width * (0.3 + 0.4 * (step / 20)), box.y + box.height * 0.5);
    await page.clock.runFor(16);
  }
  // Input is gathered after drawing, so let the last stroke reach the image.
  await page.clock.runFor(32);
}

/** The canvas's light: every pixel's three channels, summed. */
async function totalLight(page: Page): Promise<number> {
  const { width, height, rgb } = await readCanvasPixels(page);
  let total = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue] = rgb(x, y);

      total += red + green + blue;
    }
  }

  return total;
}

// ---- GPU output through the mounted component
test('Ribbon hover pulse lights the strands the pointer swept, then leaves the ribbon as it was', async ({
  page,
}) => {
  const canvas = await openProbe(page);
  const before = await canvas.screenshot();
  const lightBefore = await totalLight(page);

  await sweep(page);
  // A pulse only adds light: it multiplies a strand's brightness by 1 or more.
  expect(await changedPixels(page, before, await canvas.screenshot())).toBeGreaterThan(500);
  expect(await totalLight(page)).toBeGreaterThan(lightBefore);

  await page.clock.runFor(PULSE_OVER_MS);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
});

test('Ribbon with hoverPulse off ignores the pointer', async ({ page }) => {
  const canvas = await openProbe(page, { hoverPulse: false });
  const before = await canvas.screenshot();

  await sweep(page);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
});

test('Ribbon launches no hover pulse under the paused motion policy', async ({ page }) => {
  const canvas = await openProbe(page, { motionPolicy: 'paused' });
  const before = await canvas.screenshot();

  await sweep(page);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
});
