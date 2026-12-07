// The Ribbon's intro (SHA-357) through the real GPU, on the pulse probe,
// whose Ribbon holds still: with the intro on, only the intro and a hover
// pulse can change the image. These keep no baseline: each compares frames
// of its own loads with each other. The browser clock is paused as soon as
// the scene draws and stepped by hand from there. Headless Chromium takes
// the WebGL2 fallback (ADR 0003), so this is also the check that the intro
// compiles there.
import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { changedPixels, readCanvasPixels } from './helpers';

// The intro lands after introSeconds plus introStagger, 1.5 s and 0.3 s.
// Add margin.
const INTRO_OVER_MS = 2400;

// A pulse is over one life after the cursor lets it go, plus the longest
// wait the stagger gives a strand: 2.5 s and 0.15 s. Add margin.
const PULSE_OVER_MS = 3200;

// The share of the canvas's width the sweep below starts at. The fastest
// strand's front takes about 1.1 s to get this far.
const SWEEP_FROM = 0.75;

type Policy = 'auto' | 'off' | 'paused';

// ---- Controlled browser input
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
});

/**
 * Loads the probe with the intro on or off under a motion policy, and
 * pauses the browser clock once the scene has drawn. With the intro on at
 * full motion, the pause lands a few frames into the intro.
 *
 * A test loads the probe twice in one page, and the clock stays paused
 * across a load, so each load first sets it running again: a scene draws
 * no frame under a stopped clock.
 */
async function openProbe(page: Page, { intro, policy }: { intro: boolean; policy: Policy }) {
  await page.clock.resume();
  await page.goto(`/dev/ribbon-pulse-probe?intro=${intro ? 1 : 0}&reducedMotion=${policy}`);
  const canvas = page.locator('[data-pulse-probe] canvas').first();

  await canvas.waitFor();
  await expect(page.locator('[data-pulse-probe]')).toContainText(/ticks: [1-9]/);
  // Pause a minute ahead of the page's clock: a fixed time would be in the
  // past on a test's second load.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
  // The HTML monitor overlaps the canvas but is not part of the GPU output.
  await page.addStyleTag({ content: '[data-testid="shaders-monitor"] { visibility: hidden; }' });

  return canvas;
}

/**
 * How many pixels from `SWEEP_FROM` across to the right edge are lit: more
 * than a few levels off the page's color, read at the canvas's top right
 * corner, which the ribbon never reaches.
 */
async function litPastSweepStart(page: Page): Promise<number> {
  const { width, height, rgb } = await readCanvasPixels(page);
  const [pageRed, pageGreen, pageBlue] = rgb(width - 1, 0);
  let lit = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = Math.floor(width * SWEEP_FROM); x < width; x += 1) {
      const [red, green, blue] = rgb(x, y);

      if (Math.abs(red - pageRed) + Math.abs(green - pageGreen) + Math.abs(blue - pageBlue) > 6) {
        lit += 1;
      }
    }
  }

  return lit;
}

// ---- GPU output through the mounted component
test('Ribbon intro draws the ribbon in, and lands on the ribbon an intro-off load draws', async ({
  page,
}) => {
  const canvas = await openProbe(page, { intro: true, policy: 'off' });

  await page.clock.runFor(64);
  const early = await canvas.screenshot();

  await page.clock.runFor(INTRO_OVER_MS);
  const landed = await canvas.screenshot();

  // Early on, most of the ribbon has not drawn in yet.
  expect(await changedPixels(page, early, landed), 'early frame against landed').toBeGreaterThan(
    5000,
  );

  const off = await openProbe(page, { intro: false, policy: 'off' });

  await page.clock.runFor(64);
  expect(
    await changedPixels(page, landed, await off.screenshot()),
    'landed against an intro-off load',
  ).toBe(0);
});

// Both count as reduced motion: `auto` on a system that asks for less
// motion, and `paused`, which posters and baselines load under. Under
// either the intro skips to the finished ribbon, so a load with the intro
// on draws what a load with it off does, from its first frames.
for (const policy of ['auto', 'paused'] as const) {
  test(`Ribbon intro skips to the finished ribbon under the ${policy} policy`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });

    const skipped = await openProbe(page, { intro: true, policy });

    await page.clock.runFor(64);
    const first = await skipped.screenshot();

    const off = await openProbe(page, { intro: false, policy });

    await page.clock.runFor(64);
    expect(await changedPixels(page, first, await off.screenshot())).toBe(0);
  });
}

// The mask multiplies after the pulse, so a pulse launched where a strand
// has not drawn in yet shows nothing there. It is still launched: once the
// strands draw in under it, its light shows.
test('Ribbon hover pulse during the intro lights nothing ahead of the front', async ({ page }) => {
  const canvas = await openProbe(page, { intro: true, policy: 'off' });
  const box = await canvas.boundingBox();

  if (!box) throw new Error('The probe canvas has no bounding box');

  // A short sweep along the ribbon's axis, over its far end, where no
  // strand has drawn in this early. One move per 16 ms frame.
  for (let step = 0; step <= 8; step++) {
    await page.mouse.move(
      box.x + box.width * (SWEEP_FROM + 0.02 + 0.18 * (step / 8)),
      box.y + box.height * 0.5,
    );
    await page.clock.runFor(16);
  }
  // Input is gathered after drawing, so let the last stroke reach the image.
  await page.clock.runFor(32);
  expect(await litPastSweepStart(page), 'lit pixels ahead of the front').toBe(0);

  // The intro has landed and the pulse is still alive.
  await page.clock.runFor(INTRO_OVER_MS - 600);
  const pulsing = await canvas.screenshot();

  await page.clock.runFor(PULSE_OVER_MS);
  expect(
    await changedPixels(page, pulsing, await canvas.screenshot()),
    'the pulse over the drawn strands',
  ).toBeGreaterThan(50);
});
