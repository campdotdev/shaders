import { expect, test } from './fixtures';
import { type CanvasPixels, changedPixels, readCanvasPixels, waitForShader } from './helpers';

test('Aurora — default story', async ({ page }) => {
  await page.goto('/components/aurora?visualTest=1');
  await waitForShader(page);
  await expect(page.locator('canvas').first()).toHaveScreenshot('aurora-default.png');
});

test('Aurora — Voronoi edges move and produce different curtains from the original', async ({
  page,
}) => {
  const capture = async (pattern: 'edges' | 'original', phase: number) => {
    await page.goto(`/dev/aurora-curtains?pattern=${pattern}&visualTest=1&phaseTime=${phase}`);
    const name = pattern === 'edges' ? 'Voronoi edges' : 'Original';

    await expect(page.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
    await waitForShader(page);

    return page.locator('canvas').first().screenshot();
  };
  const edges = await capture('edges', 0);
  const original = await capture('original', 0);
  const later = await capture('edges', 4.75);
  const bounds = await page.locator('canvas').first().boundingBox();
  const minimum = bounds!.width * bounds!.height * 0.1;

  expect(await changedPixels(page, edges, original)).toBeGreaterThan(minimum);
  expect(await changedPixels(page, edges, later)).toBeGreaterThan(minimum);
});

function isMint([red, green, blue]: [number, number, number]) {
  return green >= 190 && blue >= 160 && green - red >= 30;
}

function expectVeinsToFollowRidges(stone: CanvasPixels, raw: CanvasPixels) {
  let samples = 0;
  let veins = 0;
  let aligned = 0;
  let dark = 0;

  for (let y = 16; y < stone.height - 16; y += 3) {
    for (let x = 16; x < stone.width - 16; x += 3) {
      const color = stone.rgb(x, y);

      samples++;
      if (color[1] < 90) dark++;
      if (!isMint(color)) continue;
      veins++;

      const level = raw.rgb(x, y)[0];

      if (level > 128 && level < 146) aligned++;
    }
  }

  expect(dark / samples).toBeGreaterThan(0.5);
  expect(veins / samples).toBeGreaterThan(0.005);
  expect(veins / samples).toBeLessThan(0.15);
  expect(aligned / veins).toBeGreaterThan(0.95);
}

test('Mineral veins — bright seams follow the same ridge level as the field moves', async ({
  page,
}) => {
  for (const phase of [0, 4.75]) {
    const timing = `visualTest=1&phaseTime=${phase}`;

    await page.goto(`/dev/aurora-ridges?view=veins&${timing}`);
    await expect(page.getByRole('button', { name: 'Mineral veins' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await waitForShader(page);
    const stone = await readCanvasPixels(page);

    await page.goto(`/dev/aurora-ridges?view=raw&${timing}`);
    await waitForShader(page);
    const raw = await readCanvasPixels(page);

    expectVeinsToFollowRidges(stone, raw);
  }
});

function sampleField({ width, height, rgb }: CanvasPixels, half: 0 | 1) {
  const samples: number[] = [];
  let tint = 0;

  for (let y = Math.floor(height / 5); y < height * 0.8; y += 12) {
    for (let x = 16; x < width / 2 - 16; x += 12) {
      const channels = rgb(x + Math.floor((half * width) / 2), y);

      tint = Math.max(tint, Math.max(...channels) - Math.min(...channels));
      samples.push(channels[0]);
    }
  }

  expect(tint).toBeLessThanOrEqual(2);
  expect(Math.max(...samples) - Math.min(...samples)).toBeGreaterThan(80);

  return samples;
}

test('Aurora — the ridges and sharp fractal noise produce distinct moving fields', async ({
  page,
}) => {
  const capture = async (phase: number) => {
    await page.goto(`/dev/aurora-ridges?view=compare&visualTest=1&phaseTime=${phase}`);
    await expect(page.getByRole('heading', { name: 'Ridge comparison' })).toBeVisible();
    await waitForShader(page);
    const pixels = await readCanvasPixels(page);
    const ridges = sampleField(pixels, 0);
    const noise = sampleField(pixels, 1);

    expect(ridges).not.toEqual(noise);

    return { ridges, noise };
  };

  const start = await capture(0);
  const later = await capture(4.75);

  expect(later.ridges).not.toEqual(start.ridges);
  expect(later.noise).not.toEqual(start.noise);
});

test('Aurora — the curtains are not flat', async ({ page }) => {
  await page.goto('/components/aurora?visualTest=1');
  await waitForShader(page);

  const shot = await page.locator('canvas').first().screenshot();
  const spreads = await page.evaluate(async (pngBase64) => {
    const response = await fetch(`data:image/png;base64,${pngBase64}`);
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = document.createElement('canvas');

    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d')!;

    context.drawImage(bitmap, 0, 0);

    const spreadAcross = (yFraction: number) => {
      const y = Math.min(bitmap.height - 1, Math.floor(bitmap.height * yFraction));
      const row = context.getImageData(0, y, bitmap.width, 1).data;
      let darkest = Number.POSITIVE_INFINITY;
      let brightest = Number.NEGATIVE_INFINITY;

      for (let step = 0; step <= 200; step += 1) {
        const x = Math.min(bitmap.width - 1, Math.floor((bitmap.width * step) / 200));
        const luminance = ((row[x * 4] ?? 0) + (row[x * 4 + 1] ?? 0) + (row[x * 4 + 2] ?? 0)) / 3;

        darkest = Math.min(darkest, luminance);
        brightest = Math.max(brightest, luminance);
      }

      return brightest - darkest;
    };

    return [0.25, 0.5, 0.75].map(spreadAcross);
  }, shot.toString('base64'));

  for (const spread of spreads) {
    expect(spread, `row spreads: ${JSON.stringify(spreads)}`).toBeGreaterThan(20);
  }
});
