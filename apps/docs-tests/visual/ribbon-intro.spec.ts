import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { changedPixels, readCanvasPixels } from './helpers';

const INTRO_OVER_MS = 2400;

const PULSE_OVER_MS = 3200;

const SWEEP_FROM = 0.75;

type Policy = 'auto' | 'off' | 'paused';

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
});

async function openProbe(page: Page, { intro, policy }: { intro: boolean; policy: Policy }) {
  await page.clock.resume();
  await page.goto(`/dev/ribbon-pulse-probe?intro=${intro ? 1 : 0}&reducedMotion=${policy}`);
  const canvas = page.locator('[data-pulse-probe] canvas').first();

  await canvas.waitFor();
  await expect(page.locator('[data-pulse-probe]')).toContainText(/ticks: [1-9]/);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60_000);
  await page.addStyleTag({ content: '[data-testid="shaders-monitor"] { visibility: hidden; }' });

  return canvas;
}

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

test('Ribbon intro draws the ribbon in, and lands on the ribbon an intro-off load draws', async ({
  page,
}) => {
  const canvas = await openProbe(page, { intro: true, policy: 'off' });

  await page.clock.runFor(64);
  const early = await canvas.screenshot();

  await page.clock.runFor(INTRO_OVER_MS);
  const landed = await canvas.screenshot();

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

test('Ribbon hover pulse during the intro lights nothing ahead of the front', async ({ page }) => {
  const canvas = await openProbe(page, { intro: true, policy: 'off' });
  const box = await canvas.boundingBox();

  if (!box) throw new Error('The probe canvas has no bounding box');

  for (let step = 0; step <= 8; step++) {
    await page.mouse.move(
      box.x + box.width * (SWEEP_FROM + 0.02 + 0.18 * (step / 8)),
      box.y + box.height * 0.5,
    );
    await page.clock.runFor(16);
  }
  await page.clock.runFor(32);
  expect(await litPastSweepStart(page), 'lit pixels ahead of the front').toBe(0);

  await page.clock.runFor(INTRO_OVER_MS - 600);
  const pulsing = await canvas.screenshot();

  await page.clock.runFor(PULSE_OVER_MS);
  expect(
    await changedPixels(page, pulsing, await canvas.screenshot()),
    'the pulse over the drawn strands',
  ).toBeGreaterThan(50);
});
