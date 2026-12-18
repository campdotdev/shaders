import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { type CanvasPixels, readCanvasPixels, waitForShader } from './helpers';

test('Bloom — default story', async ({ page }) => {
  await page.goto('/components/bloom?visualTest=1');
  await waitForShader(page);

  const backend = await page.evaluate(
    () => (window as unknown as { __shadersBackend?: string }).__shadersBackend,
  );

  expect(backend).toBe('webgl2');
  await expect(page.locator('canvas').first()).toHaveScreenshot('bloom-default.png');
});

async function probePixels(page: Page, query: string): Promise<CanvasPixels> {
  await page.goto(`/dev/bloom-probe?visualTest=1${query}`);
  await page.locator('canvas').first().waitFor();
  await waitForShader(page);

  return readCanvasPixels(page);
}

function compare(before: CanvasPixels, after: CanvasPixels) {
  let brighter = 0;
  let darker = 0;

  for (let y = 0; y < before.height; y++) {
    for (let x = 0; x < before.width; x++) {
      const [red, green, blue] = before.rgb(x, y);
      const [nextRed, nextGreen, nextBlue] = after.rgb(x, y);
      const change = nextRed + nextGreen + nextBlue - (red + green + blue);

      if (change > 3) brighter++;
      if (change < -3) darker++;
    }
  }

  return { brighter, darker };
}

const MIN_BRIGHTER_PIXELS = 20_000;

test('Bloom — the glow brightens the photo and darkens none of it', async ({ page }) => {
  const without = await probePixels(page, '&bloom=none');
  const bloomed = await probePixels(page, '');
  const { brighter, darker } = compare(without, bloomed);

  expect(brighter).toBeGreaterThan(MIN_BRIGHTER_PIXELS);
  expect(darker).toBe(0);
});

test('Bloom — a strength of 0 matches the photo with no Bloom', async ({ page }) => {
  const without = await probePixels(page, '&bloom=none');
  const off = await probePixels(page, '&strength=0');
  const { brighter, darker } = compare(without, off);

  expect(brighter + darker).toBe(0);
});

test('Bloom — a wider radius reaches further and takes nothing away', async ({ page }) => {
  const tight = await probePixels(page, '&radius=0');
  const wide = await probePixels(page, '&radius=1');
  const { brighter, darker } = compare(tight, wide);

  expect(brighter).toBeGreaterThan(MIN_BRIGHTER_PIXELS);
  expect(darker).toBe(0);
});

test('Bloom — a threshold no pixel passes blooms nothing', async ({ page }) => {
  const without = await probePixels(page, '&bloom=none');
  const high = await probePixels(page, '&threshold=4');
  const { brighter, darker } = compare(without, high);

  expect(brighter + darker).toBe(0);
});

function addedLight(without: CanvasPixels, bloomed: CanvasPixels): number {
  let added = 0;

  for (let y = 0; y < without.height; y++) {
    for (let x = 0; x < without.width; x++) {
      const [red, green, blue] = without.rgb(x, y);
      const [nextRed, nextGreen, nextBlue] = bloomed.rgb(x, y);

      added += nextRed + nextGreen + nextBlue - (red + green + blue);
    }
  }

  return added / (without.width * without.height);
}

test('Bloom — the glow adds the same light at 1x and at 2x', async ({ page, browser }) => {
  const dials = '&threshold=0&radius=1&strength=0.2';
  const atOne = addedLight(await probePixels(page, '&bloom=none'), await probePixels(page, dials));

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2,
  });
  const densePage = await context.newPage();
  const atTwo = addedLight(
    await probePixels(densePage, '&bloom=none'),
    await probePixels(densePage, dials),
  );

  await context.close();

  expect(atOne).toBeGreaterThan(1);
  expect(atTwo / atOne).toBeGreaterThan(0.95);
  expect(atTwo / atOne).toBeLessThan(1.05);
});

test.describe('Bloom on a shallow strand', () => {
  test.use({ viewport: { width: 1024, height: 480 }, deviceScaleFactor: 2 });

  test('keeps the light steady as the strand crosses pixel rows', async ({ page }) => {
    const image = await probePixels(page, '&source=line&threshold=0.22');
    const columns: number[] = [];

    for (let x = 256; x < image.width - 256; x++) {
      let light = 0;

      for (let y = image.height / 2 - 120; y < image.height / 2 + 120; y++) {
        const blue = image.rgb(x, y)[2] / 255;

        light += blue <= 0.04045 ? blue / 12.92 : ((blue + 0.055) / 1.055) ** 2.4;
      }
      columns.push(light);
    }

    columns.sort((a, b) => a - b);
    const percentile = (fraction: number) => columns[Math.floor(fraction * columns.length)]!;
    const median = percentile(0.5);

    expect(median).toBeGreaterThan(2);
    expect((percentile(0.95) - percentile(0.05)) / median).toBeLessThan(0.03);
  });
});

test.describe('Bloom on the moving Ribbon', () => {
  test.use({ viewport: { width: 896, height: 597 }, deviceScaleFactor: 2 });

  test('translates the glow with the strands across pixel rows', async ({ page }) => {
    const query = '&source=ribbon&phaseTime=4.5';
    const before = await probePixels(page, query);
    const after = await probePixels(page, `${query}&offsetY=${1 / before.height}`);

    let worstPatch = 0;
    let brightestPatch = 0;

    for (let y = 160; y + 8 <= before.height - 160; y += 8) {
      for (let x = 48; x < before.width - 48; x += 8) {
        let difference = 0;
        let light = 0;

        for (let dy = 0; dy < 8; dy++) {
          for (let dx = 0; dx < 8; dx++) {
            const blue = before.rgb(x + dx, y + dy)[2];

            light += blue;
            difference += blue - after.rgb(x + dx, y + dy - 1)[2];
          }
        }
        brightestPatch = Math.max(brightestPatch, light / 64);
        worstPatch = Math.max(worstPatch, Math.abs(difference) / 64);
      }
    }

    expect(brightestPatch).toBeGreaterThan(128);
    expect(worstPatch).toBeLessThan(3);
  });
});
