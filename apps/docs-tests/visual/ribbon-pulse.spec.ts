// The Ribbon's hover and press pulses through pointer input and the real
// GPU, on a dev probe whose Ribbon holds still. The browser clock fixes the
// timing of every move, so a sweep lights the same strands on every run.
// These keep no baseline: each compares frames of one load with each other.
// Headless Chromium takes the WebGL2 fallback (ADR 0003), so this is also
// the check that the pulse loop in the vertex stage compiles there.
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { type CanvasPixels, changedPixels, readCanvasPixels } from './helpers';

// A pulse is over one life after the cursor lets it go, plus the longest
// wait the stagger gives a strand: 2.5 s and 0.15 s. Add margin.
const PULSE_OVER_MS = 3200;

// ---- Controlled browser input
async function openProbe(
  page: Page,
  { hoverPulse = true, pressPulse = false, motionPolicy = 'auto' } = {},
) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto(pressPulse ? '/dev/ribbon-pulse-probe?press=1' : '/dev/ribbon-pulse-probe');
  const canvas = page.locator('[data-pulse-probe] canvas').first();

  await canvas.waitFor();
  await expect(page.locator('[data-pulse-probe]')).toContainText(/ticks: [1-9]/);
  await page.getByLabel('Hover pulse').setChecked(hoverPulse);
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

// Compare the same pixels before and after a press so a bright knot
// cannot pass for a pulse. The bounds are fractions of the canvas width.
function peakGain(before: CanvasPixels, frame: CanvasPixels, from = 0, to = 1) {
  const left = Math.floor(frame.width * from);
  const right = Math.floor(frame.width * to);
  let brightest = 0;

  for (let y = 0; y < frame.height; y += 1) {
    for (let x = left; x < right; x += 1) {
      const [r, g, b] = frame.rgb(x, y);
      const [r0, g0, b0] = before.rgb(x, y);

      brightest = Math.max(brightest, r + g + b - r0 - g0 - b0);
    }
  }

  return brightest;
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

test('A scripted press sends two bright fronts out from the center', async ({ page }) => {
  await openProbe(page, { hoverPulse: false, pressPulse: true });
  const before = await readCanvasPixels(page);

  await page.getByRole('button', { name: 'Press the center' }).click();
  await page.clock.runFor(352);
  const frame = await readCanvasPixels(page);

  // The fronts have separated, but neither has reached the outer fifth.
  // Check each against the strands ahead so a uniform flash cannot pass.
  expect(peakGain(before, frame, 0.25, 0.45)).toBeGreaterThan(
    peakGain(before, frame, 0, 0.2) + 200,
  );
  expect(peakGain(before, frame, 0.55, 0.75)).toBeGreaterThan(
    peakGain(before, frame, 0.8, 1) + 200,
  );
});

test('A press near the left edge fades the orbs as they reach the far side', async ({ page }) => {
  const canvas = await openProbe(page, { hoverPulse: false, pressPulse: true });
  const before = await readCanvasPixels(page);

  await canvas.click({ position: { x: 32, y: 220 } });
  await page.clock.runFor(64);
  await page.clock.fastForward(832);
  const midFlight = peakGain(before, await readCanvasPixels(page));

  // The last orbs still reach the rightmost eighth, but the bright
  // cores dim as they approach the edge.
  await page.clock.fastForward(544);
  const nearEdge = peakGain(before, await readCanvasPixels(page), 7 / 8);

  expect(nearEdge).toBeGreaterThan(90);
  expect(nearEdge).toBeLessThan(midFlight / 2);

  // After 2 s of travel, only the faint strand trails remain.
  await page.clock.fastForward(800);
  expect(peakGain(before, await readCanvasPixels(page))).toBeLessThan(80);
});

test('Turning hover off preserves a press, and paused motion clears both inputs', async ({
  page,
}) => {
  const canvas = await openProbe(page, { pressPulse: true });
  const before = await canvas.screenshot();
  const press = page.getByRole('button', { name: 'Press the center' });
  const hover = page.getByLabel('Hover pulse');
  const policy = page.getByLabel('Motion policy');

  await press.click();
  await page.clock.runFor(64);
  await hover.uncheck();
  await page.clock.runFor(64);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBeGreaterThan(500);

  await hover.check();
  await sweep(page);
  await policy.selectOption('paused');
  await page.clock.runFor(64);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);

  // A press while paused should never replay when motion returns.
  await press.click();
  await policy.selectOption('off');
  await page.clock.runFor(64);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
});

test('Holding a press grows one light at the pointer, even above the strands', async ({ page }) => {
  const canvas = await openProbe(page, { hoverPulse: false, pressPulse: true });
  const box = await canvas.boundingBox();

  if (!box) throw new Error('The probe canvas has no bounding box');
  const before = await canvas.screenshot();

  // Press in the empty space above the ribbon. All the light should
  // stay near this point until release, even after a full pulse lifetime.
  const x = Math.round(box.width / 2);
  const y = Math.round(box.height * 0.18);

  await page.mouse.move(box.x + x, box.y + y);
  await page.mouse.down();
  await page.clock.runFor(64);
  const initial = await changedPixels(page, before, await canvas.screenshot());

  await page.clock.fastForward(PULSE_OVER_MS);
  await page.clock.runFor(32);
  const full = await changedPixels(page, before, await canvas.screenshot());

  expect(initial).toBeGreaterThan(50);
  expect(full).toBeGreaterThan(initial * 2);
  const charged = await readCanvasPixels(page);

  expect(Math.max(...charged.rgb(x, y))).toBeGreaterThan(160);

  await page.mouse.up();
  await page.clock.runFor(64);
  await page.clock.fastForward(400);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBeGreaterThan(500);
  await page.clock.fastForward(PULSE_OVER_MS);
  await page.clock.runFor(32);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
});
