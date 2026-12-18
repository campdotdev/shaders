import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { changedPixels } from './helpers';

async function openProbe(page: Page, source = 'LiquidGradient') {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/dev/cursor-smudge-probe');
  const canvas = page.locator('canvas').first();

  await canvas.waitFor();
  await expect(page.locator('[data-smudge-probe]')).toContainText(/ticks: [1-9]/);
  if (source === 'LinearGradient') {
    await page.getByRole('combobox', { name: 'Source', exact: true }).click();
    await page.getByRole('option', { name: 'LinearGradient', exact: true }).click();
  }
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
  await page.clock.runFor(64);
  await page.addStyleTag({ content: '[data-testid="shaders-monitor"] { visibility: hidden; }' });

  return canvas;
}

async function swipe(page: Page) {
  const box = await page.locator('canvas').first().boundingBox();

  if (!box) throw new Error('The smudge canvas has no bounding box');
  for (let step = 0; step <= 12; step++) {
    await page.mouse.move(box.x + box.width * (0.2 + step * 0.05), box.y + box.height * 0.6);
    await page.clock.runFor(16);
  }
  await page.clock.runFor(32);
}

test('CursorSmudge pulls a still LiquidGradient along a swipe', async ({ page }) => {
  const canvas = await openProbe(page);

  await swipe(page);
  await expect(canvas).toHaveScreenshot('cursor-smudge-active.png');
});

for (const source of ['LiquidGradient', 'LinearGradient']) {
  test(`CursorSmudge distorts ${source} and returns to its original image`, async ({ page }) => {
    const canvas = await openProbe(page, source);
    const before = await canvas.screenshot();

    await swipe(page);
    expect(await changedPixels(page, before, await canvas.screenshot())).toBeGreaterThan(500);
    await page.clock.runFor(4000);
    expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
  });
}

test('CursorSmudge at zero strength leaves the GPU image unchanged', async ({ page }) => {
  const canvas = await openProbe(page);
  const strength = page.getByRole('slider', { name: 'Strength', exact: true });

  await strength.press('Home');
  await expect(strength).toHaveAttribute('aria-valuenow', '0');
  await page.clock.runFor(32);
  const before = await canvas.screenshot();

  await swipe(page);
  expect(await changedPixels(page, before, await canvas.screenshot())).toBe(0);
});

test('zero decay holds the GPU distortion until recovery or clearing is requested', async ({
  page,
}) => {
  const canvas = await openProbe(page);
  const decay = page.getByRole('slider', { name: 'Decay', exact: true });

  await page.getByRole('checkbox', { name: 'Keep drawing for GPU measurement' }).check();
  await decay.press('Home');
  await expect(decay).toHaveAttribute('aria-valuenow', '0');
  await page.clock.runFor(32);
  const original = await canvas.screenshot();

  await swipe(page);
  const held = await canvas.screenshot();

  expect(await changedPixels(page, original, held)).toBeGreaterThan(500);
  await page.clock.runFor(6000);
  expect(await changedPixels(page, held, await canvas.screenshot())).toBe(0);

  await decay.press('End');
  await page.clock.runFor(64);
  expect(await changedPixels(page, original, await canvas.screenshot())).toBeGreaterThan(100);
  await page.clock.runFor(1000);
  expect(await changedPixels(page, original, await canvas.screenshot())).toBe(0);

  await decay.press('Home');
  await page.clock.runFor(32);
  await swipe(page);
  expect(await changedPixels(page, original, await canvas.screenshot())).toBeGreaterThan(500);
  await page.getByRole('slider', { name: 'Strength', exact: true }).press('Home');
  await page.clock.runFor(32);
  expect(await changedPixels(page, original, await canvas.screenshot())).toBe(0);
});
