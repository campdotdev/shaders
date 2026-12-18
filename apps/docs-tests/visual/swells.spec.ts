import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { readCanvasPixels, waitForShader } from './helpers';

test('Swells — default story', async ({ page }) => {
  await page.goto('/components/swells?visualTest=1');
  await waitForShader(page);

  const backend = await page.evaluate(
    () => (window as unknown as { __shadersBackend?: string }).__shadersBackend,
  );

  expect(backend).toBe('webgl2');
  await expect(page.locator('canvas').first()).toHaveScreenshot('swells-default.png');
});

test('Swells — page background above the horizon, lit ground below', async ({ page }) => {
  await page.goto('/components/swells?visualTest=1');
  await waitForShader(page);

  const pixels = await readCanvasPixels(page);
  const across = (y: number) =>
    Array.from({ length: 41 }, (_, step) =>
      pixels.rgb(Math.min(pixels.width - 1, Math.floor((pixels.width * step) / 40)), y),
    );
  const brightnessOf = ([red, green, blue]: [number, number, number]) => (red + green + blue) / 3;

  const sky = across(Math.floor(pixels.height * 0.05)).map(brightnessOf);

  expect(Math.max(...sky) - Math.min(...sky), 'sky is one flat background').toBeLessThan(4);

  const groundRows = [0.7, 0.8, 0.9].map((share) => across(Math.floor(pixels.height * share)));
  const ground = groundRows.flat();
  const brightness = ground.map(brightnessOf);

  expect(mean(brightness) - mean(sky), 'ground over the background').toBeGreaterThan(60);

  const meanOf = (channel: 0 | 2) => mean(ground.map((pixel) => pixel[channel]));

  expect(meanOf(2), 'default colors: mean blue over mean red').toBeGreaterThan(meanOf(0) + 40);
  expect(Math.max(...brightness) - Math.min(...brightness), 'slope light spread').toBeGreaterThan(
    12,
  );
});

const PROBE = '/dev/swells-probe?visualTest=1';

async function groundBrightness(page: Page, query: string): Promise<number[]> {
  return bandBrightness(await probeRows(page, query), 0.65, 0.98);
}

async function sampleRows(page: Page): Promise<number[][]> {
  const { width, height, rgb } = await readCanvasPixels(page);
  const rows: number[][] = [];

  for (let y = 0; y < height; y += 8) {
    const row: number[] = [];

    for (let x = 0; x < width; x += 8) {
      const [red, green, blue] = rgb(x, y);

      row.push((red + green + blue) / 3);
    }
    rows.push(row);
  }

  return rows;
}

async function probeRows(page: Page, query: string): Promise<number[][]> {
  await page.goto(`${PROBE}${query}`);
  await page.locator('canvas').first().waitFor();
  await waitForShader(page);

  return sampleRows(page);
}

function bandShift(before: number[][], after: number[][], top: number, bottom: number): number {
  return mean(bandBrightness(after, top, bottom)) - mean(bandBrightness(before, top, bottom));
}

function bandBrightness(rows: number[][], top: number, bottom: number): number[] {
  return rows.slice(Math.floor(rows.length * top), Math.floor(rows.length * bottom)).flat();
}

const SKY_TOP = 0.12;

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

test('Swells — lit faces are brighter than shaded ones', async ({ page }) => {
  const lightBehind = mean(await groundBrightness(page, '&lightAngle=180'));
  const lightAhead = mean(await groundBrightness(page, '&lightAngle=0'));

  expect(lightBehind - lightAhead, 'light behind minus light ahead').toBeGreaterThan(60);
});

test('Swells — relief 0 and ripples 0 give flat, smooth ground', async ({ page }) => {
  const flat = await groundBrightness(page, '&relief=0&ripples=0');

  expect(Math.max(...flat) - Math.min(...flat), 'flat ground spread').toBeLessThan(6);
  expect(mean(flat), 'flat ground is lit').toBeGreaterThan(40);
});

test('Swells — the sky above the horizon is transparent', async ({ page }) => {
  const rows = await probeRows(page, '&sheen=1&haze=0.04&background=white');

  expect(Math.min(...bandBrightness(rows, SKY_TOP, 0.22)), 'darkest sky sample').toBeGreaterThan(
    252,
  );
});

test('Swells — a camera below the tallest crests still sees sky and ground', async ({ page }) => {
  const rows = await probeRows(page, '&altitude=0.7&relief=0.9&background=white');

  expect(Math.min(...bandBrightness(rows, SKY_TOP, 0.22)), 'darkest sky sample').toBeGreaterThan(
    252,
  );
  expect(mean(bandBrightness(rows, 0.65, 0.98)), 'mean ground brightness').toBeLessThan(230);
});

test('Swells — haze fades the far surface and leaves the near ground', async ({ page }) => {
  const clear = await probeRows(page, '&lightAngle=180');
  const hazy = await probeRows(page, '&lightAngle=180&haze=0.08');

  expect(bandShift(hazy, clear, 0.3, 0.4), 'far band, clear minus hazy').toBeGreaterThan(50);
  expect(
    Math.abs(bandShift(clear, hazy, 0.85, 0.95)),
    'near ground, clear against hazy',
  ).toBeLessThan(15);
});

test('Swells — haze blends toward its color, then fades out', async ({ page }) => {
  const clear = await probeRows(page, '&lightAngle=180');
  const white = await probeRows(page, '&lightAngle=180&haze=0.3&hazeColor=white');

  expect(
    bandShift(clear, white, 0.85, 0.95),
    'near ground, white haze minus clear',
  ).toBeGreaterThan(25);
  expect(bandShift(clear, white, 0.35, 0.45), 'further out, white haze minus clear').toBeLessThan(
    -25,
  );
});

test('Swells — no sky shows between the far crests', async ({ page }) => {
  const rows = await probeRows(page, '&lightAngle=180');
  const skyTop = Math.floor(rows.length * SKY_TOP);
  const horizon = skyTop + rows.slice(skyTop).findIndex((row) => mean(row) > 20);

  expect(horizon, 'a horizon row below the sky').toBeGreaterThan(skyTop);

  const start = horizon + Math.ceil(rows.length * 0.02);
  const below = rows.slice(start, Math.floor(rows.length * 0.5)).flat();
  const slivers = below.filter((sample) => sample < 4).length;

  expect(slivers / below.length, 'share of black samples below the horizon').toBeLessThan(0.01);
});

async function rowsSwayingToward(
  page: Page,
  policy: 'off' | 'slow',
  centerX: number,
): Promise<number[][]> {
  return probeRows(
    page,
    `&lightAngle=180&glideSpeed=0&parallax=1&parallaxCenter=${centerX},0.5&reducedMotion=${policy}`,
  );
}

function bandChange(before: number[][], after: number[][], top: number, bottom: number): number {
  const from = bandBrightness(before, top, bottom);
  const to = bandBrightness(after, top, bottom);

  return mean(from.map((value, index) => Math.abs(value - (to[index] ?? value))));
}

function horizonRow(rows: number[][]): number {
  const skyTop = Math.floor(rows.length * SKY_TOP);

  return skyTop + rows.slice(skyTop).findIndex((row) => mean(row) > 20);
}

test('Swells — a sway toward parallaxCenter orbits the camera at a level horizon', async ({
  page,
}) => {
  const middle = await rowsSwayingToward(page, 'off', 0.5);
  const right = await rowsSwayingToward(page, 'off', 0.85);
  const horizon = horizonRow(middle);
  const farTop = (horizon + 2) / middle.length;
  const farBottom = (horizon + 8) / middle.length;

  expect(bandChange(middle, right, 0.85, 0.95), 'near ground change').toBeGreaterThan(10);
  expect(bandChange(middle, right, farTop, farBottom), 'far ground change').toBeGreaterThan(15);
  expect(
    Math.abs(horizonRow(right) - horizon),
    'horizon move, in 8-pixel rows',
  ).toBeLessThanOrEqual(1);
});

test('Swells — reduced motion holds the sway', async ({ page }) => {
  const middle = await rowsSwayingToward(page, 'slow', 0.5);
  const right = await rowsSwayingToward(page, 'slow', 0.85);
  const horizon = horizonRow(middle);
  const farTop = (horizon + 2) / middle.length;
  const farBottom = (horizon + 8) / middle.length;

  expect(bandChange(middle, right, 0.85, 0.95), 'near ground under reduced motion').toBeLessThan(1);
  expect(
    bandChange(middle, right, farTop, farBottom),
    'far ground under reduced motion',
  ).toBeLessThan(1);
  expect(horizonRow(right), 'horizon row under reduced motion').toBe(horizon);
});

const PROBE_SWELL_LENGTH = 10 / 4;

async function rowsAfterSwellTravel(page: Page, swellLengths: number): Promise<number[][]> {
  const clock = swellLengths * PROBE_SWELL_LENGTH;

  return probeRows(page, `&lightAngle=180&glideSpeed=0&swellSpeed=1&phaseTime=${clock}`);
}

const canvasChange = (before: number[][], after: number[][]) =>
  bandChange(before, after, SKY_TOP, 0.98);

test('Swells — the swells travel downwind in sets', async ({ page }) => {
  const start = await rowsAfterSwellTravel(page, 0);
  const halfLength = await rowsAfterSwellTravel(page, 0.5);
  const wholeLength = await rowsAfterSwellTravel(page, 1);

  const halfChange = canvasChange(start, halfLength);
  const wholeChange = canvasChange(start, wholeLength);

  expect(halfChange, 'half a swell length against the start').toBeGreaterThan(10);
  expect(wholeChange, 'a whole swell length against the start').toBeGreaterThan(1);
  expect(wholeChange, 'a whole swell length against half of one').toBeLessThan(halfChange);
});

async function middleColumnAfterSwellTravel(page: Page, swellLengths: number): Promise<number[]> {
  const clock = swellLengths * PROBE_SWELL_LENGTH;

  await page.goto(
    `${PROBE}&angle=0&lightAngle=180&ripples=0&glideSpeed=0&swellSpeed=1&phaseTime=${clock}`,
  );
  await page.locator('canvas').first().waitFor();
  await waitForShader(page);

  const { width, height, rgb } = await readCanvasPixels(page);
  const middle = Math.floor(width / 2);

  return Array.from({ length: height }, (_, y) => {
    const [red, green, blue] = rgb(middle, y);

    return (red + green + blue) / 3;
  });
}

function rowsMovedUp(
  before: number[],
  after: number[],
  top: number,
  bottom: number,
  reach: number,
): number {
  let best = 0;
  let bestError = Infinity;

  for (let shift = -reach; shift <= reach; shift++) {
    let error = 0;

    for (let y = top; y < bottom; y++) error += Math.abs(after[y]! - before[y + shift]!);
    if (error < bestError) {
      bestError = error;
      best = shift;
    }
  }

  return best;
}

test('Swells — the crests travel downwind, away from a camera the wind blows past', async ({
  page,
}) => {
  const start = await middleColumnAfterSwellTravel(page, 0);
  const moved = await middleColumnAfterSwellTravel(page, 0.1);
  const height = start.length;
  const top = Math.floor(height * 0.6);
  const bottom = Math.floor(height * 0.85);
  const reach = Math.floor(height * 0.1);

  const up = rowsMovedUp(start, moved, top, bottom, reach);

  expect(up, 'rows the crests moved up the canvas').toBeGreaterThan(8);
});

async function rowsWithIntro(
  page: Page,
  intro: boolean,
  policy: 'off' | 'slow' | 'paused',
): Promise<number[][]> {
  return probeRows(
    page,
    `&lightAngle=180&glideSpeed=0&intro=${intro ? 1 : 0}&reducedMotion=${policy}`,
  );
}

test('Swells — the intro plays at full motion', async ({ page }) => {
  const playing = await rowsWithIntro(page, true, 'off');
  const finished = await rowsWithIntro(page, false, 'off');

  expect(
    canvasChange(playing, finished),
    'early intro frame against the finished surface',
  ).toBeGreaterThan(5);
});

for (const policy of ['paused', 'slow'] as const) {
  test(`Swells — the intro skips under the ${policy} policy`, async ({ page }) => {
    const skipped = await rowsWithIntro(page, true, policy);
    const off = await rowsWithIntro(page, false, policy);

    expect(canvasChange(skipped, off), 'intro on against intro off').toBeLessThan(0.5);
  });
}

test('Swells — crests cast shadows under a low light', async ({ page }) => {
  const low = '&lightAngle=60&lightHeight=10';
  const unshadowed = mean(await groundBrightness(page, low));
  const shadowed = mean(await groundBrightness(page, `${low}&shadows=1`));

  expect(unshadowed - shadowed, 'ground, without shadows minus with').toBeGreaterThan(3);
});

test('Swells — skylight lifts the faces turned from the light', async ({ page }) => {
  const shaded = mean(await groundBrightness(page, '&lightAngle=0'));
  const skylit = mean(await groundBrightness(page, '&lightAngle=0&skylight=1'));

  expect(skylit - shaded, 'ground, with skylight minus without').toBeGreaterThan(20);
});

test('Swells — the rim glow brightens ground seen edge-on', async ({ page }) => {
  const plain = await probeRows(page, '&lightAngle=0');
  const glowing = await probeRows(page, '&lightAngle=0&rimGlow=1');

  expect(bandShift(plain, glowing, 0.3, 0.4), 'far band, with glow minus without').toBeGreaterThan(
    30,
  );
  expect(
    bandShift(plain, glowing, 0.85, 0.95),
    'near ground, with glow minus without',
  ).toBeLessThan(15);
});

const FOLD_VIEW =
  '&glideSpeed=0&swellSpeed=0&tilt=48&altitude=3.2&angle=42&scale=6&sharpness=0.25&ripples=0' +
  '&lightAngle=10&lightHeight=32';
const FOLDS = FOLD_VIEW + '&stretch=2.4&bend=0.7&gather=0.65';

test('Swells — stretch, bend, and gather each reshape matte folds', async ({ page }) => {
  const original = await probeRows(page, FOLD_VIEW);

  for (const setting of ['stretch=2.4', 'bend=0', 'gather=0.65']) {
    const changed = await probeRows(page, FOLD_VIEW + '&' + setting);

    expect(canvasChange(original, changed), setting).toBeGreaterThan(5);
  }
});

test('Swells — a gust lifts stationary folds and stops at zero speed', async ({ page }) => {
  const folds = FOLDS + '&billow=0.8';
  const start = await probeRows(page, folds + '&phaseTime=0');
  const lifted = await probeRows(page, folds + '&phaseTime=2');
  const still = await probeRows(page, folds + '&phaseTime=2&billowSpeed=0');

  expect(canvasChange(start, lifted), 'lift after two seconds').toBeGreaterThan(5);
  expect(canvasChange(start, still), 'lift with the gust clock stopped').toBeLessThan(1);
});

test('Swells — stretching the sheen increases the mean brightness of the folds', async ({
  page,
}) => {
  const folds = FOLDS + '&sheen=1&sheenFocus=18';
  const round = await probeRows(page, folds + '&sheenStretch=1');
  const stretched = await probeRows(page, folds + '&sheenStretch=2.5');

  expect(bandShift(round, stretched, SKY_TOP, 0.98)).toBeGreaterThan(1);
});
