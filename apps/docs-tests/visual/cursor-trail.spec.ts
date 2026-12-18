import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { changedPixels } from './helpers';

const DRAW_IN_MS = 1000;
const SETTLE_MS = 2000;

async function openProbe(page: Page, { hold = false, motionPolicy = 'auto' } = {}) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/dev/cursor-trail-probe');
  const canvas = page.locator('[data-trail-probe] canvas').first();

  await canvas.waitFor();
  await expect(page.locator('[data-trail-probe]')).toContainText(/ticks: [1-9]/);
  if (hold) {
    await page.getByRole('combobox', { name: 'Hold', exact: true }).click();
    await page.getByRole('option', { name: /^On/ }).click();
  }
  await page.getByLabel('Motion policy').selectOption(motionPolicy);
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
  await page.clock.runFor(64);
  await page.addStyleTag({ content: '[data-testid="shaders-monitor"] { visibility: hidden; }' });

  return canvas;
}

async function swipe(page: Page) {
  const box = await page.locator('[data-trail-probe] canvas').first().boundingBox();

  if (!box) throw new Error('The trail canvas has no bounding box');
  for (let step = 0; step <= 20; step++) {
    const along = step / 20;

    await page.mouse.move(
      box.x + box.width * (0.2 + 0.5 * along),
      box.y + box.height * (0.5 + 0.25 * Math.sin(along * Math.PI * 1.5)),
    );
    await page.clock.runFor(16);
  }
  await page.clock.runFor(32);
}

async function setProbeWidth(page: Page, width: number) {
  await page.locator('[data-trail-probe]').evaluate((probe, maxWidth) => {
    (probe as HTMLElement).style.maxWidth = `${maxWidth}px`;
  }, width);
  await expect
    .poll(
      async () => (await page.locator('[data-trail-probe] canvas').first().boundingBox())?.width,
    )
    .toBe(width);
}

async function togglePause(page: Page) {
  await page.getByLabel('Pause scene').evaluate((box) => (box as HTMLElement).click());
}

test('CursorTrail draws a tapering trail along a moving pointer', async ({ page }) => {
  const canvas = await openProbe(page);

  await swipe(page);
  await expect(canvas).toHaveScreenshot('cursor-trail-moving.png');
});

test('CursorTrail draws in and leaves the original image once the pointer stops', async ({
  page,
}) => {
  const canvas = await openProbe(page);
  const before = await canvas.screenshot();

  await swipe(page);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBeGreaterThan(500);
  await page.clock.runFor(DRAW_IN_MS);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
});

test('CursorTrail with hold keeps a steady spot under a still pointer', async ({ page }) => {
  const canvas = await openProbe(page, { hold: true });
  const before = await canvas.screenshot();

  await swipe(page);
  await page.clock.runFor(SETTLE_MS);
  const held = await canvas.screenshot();

  await expect(canvas).toHaveScreenshot('cursor-trail-held.png');
  await page.clock.runFor(1000);
  expect(await changedPixels(page, held, await canvas.screenshot())).toBe(0);
  await page.mouse.move(0, 0);
  await page.clock.runFor(DRAW_IN_MS);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
});

test('CursorTrail with hold brings the spot back when the window gets focus back', async ({
  page,
}) => {
  const canvas = await openProbe(page, { hold: true });
  const before = await canvas.screenshot();

  await swipe(page);
  await page.clock.runFor(SETTLE_MS);
  const held = await canvas.screenshot();

  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.clock.runFor(DRAW_IN_MS);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.clock.runFor(64);
  expect(await changedPixels(page, held, await canvas.screenshot())).toBe(0);
});

test('CursorTrail keeps a held spot when a paused scene resizes under the paused policy', async ({
  page,
}) => {
  const canvas = await openProbe(page, { hold: true, motionPolicy: 'paused' });

  await setProbeWidth(page, 800);
  const narrow = await canvas.screenshot();

  await setProbeWidth(page, 1100);
  await swipe(page);
  await page.clock.runFor(64);
  await togglePause(page);
  await setProbeWidth(page, 800);
  expect(await changedPixels(page, narrow, await canvas.screenshot())).toBeGreaterThan(500);
  await togglePause(page);
  await page.clock.runFor(64);
  expect(await changedPixels(page, narrow, await canvas.screenshot())).toBeGreaterThan(500);
});
