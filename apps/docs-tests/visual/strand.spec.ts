import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { readCanvasPixels, waitForShader } from './helpers';

const PROBE = '/dev/strand-probe?visualTest=1';
const PERSPECTIVE = `${PROBE}&camera=perspective`;

const MEASURED = '&strands=12&strandWidth=8';
const STRANDS = 12;

async function loadProbe(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.locator('canvas').first().waitFor();
  await waitForShader(page);

  const backend = await page.evaluate(
    () => (window as unknown as { __shadersBackend?: string }).__shadersBackend,
  );

  expect(backend).toBe('webgl2');
}

test('Strands — perspective view with a ball among them', async ({ page }) => {
  await loadProbe(page, PERSPECTIVE);
  await expect(page.locator('canvas').first()).toHaveScreenshot('strand-probe.png');
});

interface Band {
  top: number;
  height: number;
}

interface MiddleColumn {
  bands: Band[];
  ball: { top: number; bottom: number } | null;
}

async function middleColumn(page: Page, url: string): Promise<MiddleColumn> {
  await loadProbe(page, url);

  const { width, height, rgb } = await readCanvasPixels(page);
  const x = Math.floor(width / 2);
  const bands: Band[] = [];
  const ballRows: number[] = [];
  let top = -1;

  for (let y = 0; y < height; y += 1) {
    const [red, , blue] = rgb(x, y);
    const lit = blue > 110;

    if (lit && top < 0) top = y;
    if (!lit && top >= 0) {
      bands.push({ top, height: y - top });
      top = -1;
    }
    if (red > blue + 30) ballRows.push(y);
  }

  return {
    bands,
    ball: ballRows.length > 0 ? { top: ballRows[0]!, bottom: ballRows.at(-1)! } : null,
  };
}

const gaps = (bands: Band[]) => bands.slice(1).map((band, index) => band.top - bands[index]!.top);

test('Strands — the flat view spaces its strands evenly', async ({ page }) => {
  const { bands } = await middleColumn(page, `${PROBE}${MEASURED}&scatter=0`);

  expect(bands, 'one band per strand').toHaveLength(STRANDS);

  const steps = gaps(bands);

  expect(
    Math.max(...steps) - Math.min(...steps),
    'spread of the steps, in rows',
  ).toBeLessThanOrEqual(2);
});

test('Strands — the path projects through the perspective camera', async ({ page }) => {
  const { bands } = await middleColumn(page, `${PERSPECTIVE}${MEASURED}&mesh=0`);

  expect(bands, 'one band per strand').toHaveLength(STRANDS);

  const steps = gaps(bands);

  for (let index = 1; index < steps.length; index += 1) {
    expect(steps[index], `step ${index} against the one before`).toBeGreaterThan(steps[index - 1]!);
  }
  expect(steps.at(-1), 'nearest step against furthest').toBeGreaterThan(steps[0]! * 4);
});

test('Strands — a strand keeps its width in CSS pixels near and far', async ({ page }) => {
  const { bands } = await middleColumn(page, `${PERSPECTIVE}${MEASURED}&mesh=0`);

  expect(bands, 'one band per strand').toHaveLength(STRANDS);

  const heights = bands.map((band) => band.height);

  expect(Math.max(...heights) - Math.min(...heights), 'spread of band heights').toBeLessThanOrEqual(
    2,
  );
  expect(Math.min(...heights), 'thinnest band').toBeGreaterThanOrEqual(3);
  expect(Math.max(...heights), 'thickest band against strandWidth').toBeLessThanOrEqual(8);
});

async function strandCrossSection(page: Page, strandWidth: number) {
  await loadProbe(page, `${PROBE}&strands=1&scatter=0&strandWidth=${strandWidth}`);

  const { width, height, rgb } = await readCanvasPixels(page);
  const x = Math.floor(width / 2);
  const column = Array.from({ length: height }, (_, y) => rgb(x, y)[2]);
  const peak = Math.max(...column);

  return { peak, rows: column.filter((blue) => blue >= peak / 2).length };
}

test('Strands — a strand too thin to draw dims and keeps its width', async ({ page }) => {
  const drawable = await strandCrossSection(page, 3);
  const thin = await strandCrossSection(page, 1);

  expect(drawable.peak, 'a 3-pixel strand is lit').toBeGreaterThan(120);
  expect(thin.peak, 'thin peak against drawable peak').toBeLessThan(drawable.peak - 40);
  expect(thin.peak, 'the thin strand still draws').toBeGreaterThan(40);
  expect(Math.abs(thin.rows - drawable.rows), 'rows at half brightness').toBeLessThanOrEqual(1);
});

test('Strands — the ball hides the strands behind it', async ({ page }) => {
  const open = await middleColumn(page, `${PERSPECTIVE}${MEASURED}&mesh=0`);
  const withBall = await middleColumn(page, `${PERSPECTIVE}${MEASURED}`);
  const ball = withBall.ball;

  expect(open.bands, 'one band per strand without the ball').toHaveLength(STRANDS);
  expect(ball, 'the column crosses the ball').not.toBeNull();
  if (!ball) return;

  const drawn = (band: Band) => withBall.bands.some((other) => Math.abs(other.top - band.top) <= 1);
  const overBall = open.bands.filter((band) => band.top >= ball.top && band.top <= ball.bottom);
  const hidden = overBall.filter((band) => !drawn(band));
  const inFront = overBall.filter(drawn);
  const clear = open.bands.filter((band) => band.top > ball.bottom);

  expect(hidden.length, 'strands hidden behind the ball').toBeGreaterThanOrEqual(3);
  expect(inFront.length, 'strands drawn over the ball').toBeGreaterThanOrEqual(1);
  expect(
    Math.max(...hidden.map((band) => band.top)),
    'lowest hidden strand against highest strand in front',
  ).toBeLessThan(Math.min(...inFront.map((band) => band.top)));
  expect(clear.every(drawn), 'strands below the ball are unchanged').toBe(true);
});
