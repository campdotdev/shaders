import { expect, test } from './fixtures';
import { type CanvasPixels, changedPixels, readCanvasPixels, waitForShader } from './helpers';

function* samplePoints(frame: CanvasPixels, step: number, inset = 0) {
  for (let y = inset; y < frame.height - inset; y += step) {
    for (let x = inset; x < frame.width - inset; x += step) {
      yield { x, y, index: y * frame.width + x };
    }
  }
}

function publicHighlights(frame: CanvasPixels, stone: CanvasPixels, wave: CanvasPixels) {
  const bright = new Set<number>();
  let samples = 0;
  let aligned = 0;

  for (const { x, y, index } of samplePoints(frame, 3, 16)) {
    const [, green, blue] = frame.rgb(x, y);

    samples++;
    if (green <= 160 || blue <= 120) continue;
    bright.add(index);
    const seam = stone.rgb(x, y)[1];

    if (seam > 50 && seam < 160 && wave.rgb(x, y)[1] > 40) aligned++;
  }

  expect(bright.size / samples).toBeLessThan(0.1);
  expect(aligned / bright.size).toBeGreaterThan(0.95);

  return bright;
}

function widerSeams(frame: CanvasPixels, stone: CanvasPixels, wave: CanvasPixels) {
  const opened = new Set<number>();
  let outside = 0;
  let changedOutside = 0;
  let inside = 0;
  let unchangedInside = 0;

  for (const { x, y, index } of samplePoints(frame, 2)) {
    const color = frame.rgb(x, y);
    const resting = stone.rgb(x, y);
    const weight = wave.rgb(x, y)[1];
    const changed = color.some((value, channel) => Math.abs(value - resting[channel]!) > 2);

    if (weight === 0) {
      outside++;
      if (changed) changedOutside++;
    } else if (weight > 128) {
      inside++;
      if (!changed) unchangedInside++;
      if (color[1] > 160 && resting[1] < 80) opened.add(index);
    }
  }

  expect(outside).toBeGreaterThan(1000);
  expect(changedOutside / outside).toBeLessThan(0.001);
  expect(unchangedInside / inside).toBeGreaterThan(0.8);

  return opened;
}

const spacing = 6;

function litArea(frame: CanvasPixels, x: number, y: number) {
  let area = 0;

  for (let dy = -spacing / 2; dy < spacing / 2; dy++) {
    for (let dx = -spacing / 2; dx < spacing / 2; dx++) {
      if (frame.rgb(x + dx, y + dy)[1] > 100) area++;
    }
  }

  return area;
}

function growingDots(frame: CanvasPixels, stone: CanvasPixels, wave: CanvasPixels) {
  const growing = new Set<number>();
  let inBand = 0;
  let litCorners = 0;

  for (let y = ((frame.height / 2) % spacing) + spacing; y < frame.height - spacing; y += spacing) {
    for (let x = ((frame.width / 2) % spacing) + spacing; x < frame.width - spacing; x += spacing) {
      if (frame.rgb(x - spacing / 2, y - spacing / 2)[1] > 100) litCorners++;
      if (litArea(frame, x, y) - litArea(stone, x, y) < 6) continue;

      growing.add(y * frame.width + x);
      if (litArea(wave, x, y) >= 4) inBand++;
    }
  }

  expect(litCorners).toBe(0);
  expect(growing.size).toBeLessThan(((frame.width * frame.height) / (spacing * spacing)) * 0.1);
  expect(inBand / growing.size).toBeGreaterThan(0.95);

  return growing;
}

for (const [version, output, measure, minimum] of [
  ['public', 'fill', publicHighlights, 50],
  ['ridges', 'fill', widerSeams, 50],
  ['noise', 'fill', widerSeams, 50],
  ['ridges', 'dots', growingDots, 10],
  ['noise', 'dots', growingDots, 10],
] as const) {
  test(`Tidal Stone (${version}, ${output}) — seams open and close as the wave passes`, async ({
    page,
  }) => {
    if (output === 'dots') await page.setViewportSize({ width: 1280, height: 800 });

    const capture = async (phase: number, view = 'together') => {
      const query = new URLSearchParams({
        view,
        output,
        visualTest: '1',
        phaseTime: String(phase),
      });

      query.set(version === 'public' ? 'version' : 'pattern', version);

      await page.goto(`/dev/tidal-stone?${query}`);
      await expect(page.getByRole('heading', { name: 'Tidal Stone' })).toBeVisible();
      await waitForShader(page);

      return readCanvasPixels(page);
    };
    const stone = await capture(0, 'stone');
    const start = measure(await capture(0), stone, await capture(0, 'wave'));
    const later = measure(await capture(6), stone, await capture(6, 'wave'));

    expect([...start].filter((point) => !later.has(point)).length).toBeGreaterThan(minimum);
    expect([...later].filter((point) => !start.has(point)).length).toBeGreaterThan(minimum);
  });
}

test('Tidal Stone — Fractal Noise changes the stone and preserves the wave', async ({ page }) => {
  const capture = async (pattern: 'ridges' | 'noise', view: 'stone' | 'wave') => {
    await page.goto(`/dev/tidal-stone?pattern=${pattern}&view=${view}&visualTest=1&phaseTime=6`);
    await waitForShader(page);

    return page.locator('canvas').first().screenshot();
  };
  const ridges = await capture('ridges', 'stone');
  const noise = await capture('noise', 'stone');
  const bounds = await page.locator('canvas').first().boundingBox();

  expect(await changedPixels(page, ridges, noise)).toBeGreaterThan(
    bounds!.width * bounds!.height * 0.2,
  );
  expect(await capture('noise', 'wave')).toEqual(await capture('ridges', 'wave'));
});
