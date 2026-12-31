import { expect, test } from './fixtures';
import { type CanvasPixels, changedPixels, readCanvasPixels, waitForShader } from './helpers';

function cyanAt(frame: CanvasPixels, x: number, y: number) {
  const [, green, blue] = frame.rgb(Math.floor(x * frame.width), Math.floor(y * frame.height));

  return green > 190 && blue > 160;
}

test('the cyan band follows the wave and crosses behind the plum band when reordered', async ({
  page,
}) => {
  const capture = async (phase: number, front = 'first') => {
    await page.goto(`/dev/lines?visualTest=1&phaseTime=${phase}&front=${front}`);
    await waitForShader(page);

    return readCanvasPixels(page);
  };

  const initial = await capture(0);

  expect(cyanAt(initial, 0.25, 0.4)).toBe(true);
  expect(cyanAt(initial, 0.75, 0.6)).toBe(true);
  expect(cyanAt(initial, 0.555, 0.535)).toBe(true);
  expect(cyanAt(initial, 0.5, 0.48)).toBe(true);
  expect(cyanAt(initial, 0.5, 0.35)).toBe(false);

  const reversed = await capture(0, 'last');

  expect(cyanAt(reversed, 0.555, 0.535)).toBe(false);
  expect(cyanAt(reversed, 0.5, 0.48)).toBe(true);

  const shifted = await capture(Math.PI);

  expect(cyanAt(shifted, 0.25, 0.65)).toBe(true);
  expect(cyanAt(shifted, 0.75, 0.35)).toBe(true);
  expect(cyanAt(shifted, 0.25, 0.4)).toBe(false);
});

test('a single width changes while paused and leaves the background visible', async ({ page }) => {
  await page.goto('/dev/lines');
  const canvas = page.locator('canvas').first();

  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  const width = page.getByRole('slider', { name: 'Cyan width' });

  await width.press('Home');
  const narrow = await canvas.screenshot();

  await width.press('End');
  await expect
    .poll(async () => changedPixels(page, narrow, await canvas.screenshot()))
    .toBeGreaterThan(1000);
  const wide = await canvas.screenshot();

  expect(await changedPixels(page, wide, await canvas.screenshot())).toBe(0);
  await page.getByRole('button', { name: 'Noise', exact: true }).click();
  await expect
    .poll(async () => changedPixels(page, wide, await canvas.screenshot()))
    .toBeGreaterThan(1000);
  await expect(width).toHaveValue('20');
  await page.getByRole('button', { name: 'Wave', exact: true }).click();
  await expect.poll(async () => changedPixels(page, wide, await canvas.screenshot())).toBe(0);
  await page.getByRole('checkbox', { name: 'Background' }).check();
  await expect.poll(async () => (await readCanvasPixels(page)).rgb(60, 50)[0]).toBeGreaterThan(50);
  await page.getByRole('button', { name: 'Resume' }).click();
  const moving = await canvas.screenshot();

  await expect
    .poll(async () => changedPixels(page, moving, await canvas.screenshot()))
    .toBeGreaterThan(500);
});

test('noise moves the same bands along a different path and keeps their widths', async ({
  page,
}) => {
  const capture = async (path: string, phase: number) => {
    await page.goto(`/dev/lines?path=${path}&visualTest=1&phaseTime=${phase}`);
    await waitForShader(page);

    return readCanvasPixels(page);
  };

  const wave = await capture('wave', 0);
  const noise = await capture('noise', 0);
  const later = await capture('noise', 4.75);

  const crossSection = (frame: CanvasPixels, x: number) => {
    const rows = [];

    for (let row = 0; row < frame.height; row++) {
      if (cyanAt(frame, x, (row + 0.5) / frame.height)) rows.push(row);
    }

    expect(rows.length).toBeGreaterThan(frame.height * 0.06);

    return { width: rows.length, top: rows[0]! };
  };

  let displaced = 0;
  let moving = 0;

  for (let column = 1; column < 20; column++) {
    const original = crossSection(wave, column / 20);
    const start = crossSection(noise, column / 20);
    const end = crossSection(later, column / 20);

    expect(Math.abs(original.width - start.width)).toBeLessThanOrEqual(3);
    expect(Math.abs(start.width - end.width)).toBeLessThanOrEqual(3);
    if (Math.abs(original.top - start.top) > 10) displaced++;
    if (Math.abs(start.top - end.top) > 10) moving++;
  }

  expect(displaced).toBeGreaterThan(9);
  expect(moving).toBeGreaterThan(9);
});

function cyanBoundary(bare: CanvasPixels) {
  const x = Math.floor(bare.width * 0.38);
  const top = Array.from({ length: bare.height }, (_, y) => bare.rgb(x, y)[1]).findIndex(
    (green) => green > 190,
  );

  return { x, top };
}

test('edge glow follows the cyan boundary without lighting the entire fill or background', async ({
  page,
}) => {
  const capture = async (glow: number) => {
    await page.goto(`/dev/lines?visualTest=1&phaseTime=0&glow=${glow}`);
    await waitForShader(page);

    return readCanvasPixels(page);
  };

  const bare = await capture(0);
  const lit = await capture(1);
  const { x, top } = cyanBoundary(bare);

  expect(top).toBeGreaterThan(60);
  const greenGain = (y: number) => lit.rgb(x, y)[1] - bare.rgb(x, y)[1];

  expect(greenGain(top - 2)).toBeGreaterThan(60);
  expect(greenGain(top - 2)).toBeGreaterThan(greenGain(top - 9));
  expect(Math.abs(greenGain(top - 60))).toBeLessThan(3);
  expect(Math.abs(greenGain(top + 16))).toBeLessThan(10);
});

test('noise keeps its paused frame as glow controls change and reset', async ({ page }) => {
  await page.goto('/dev/lines?path=noise');
  const canvas = page.locator('canvas').first();
  const toggle = page.getByRole('checkbox', { name: 'Edge glow' });
  const reset = page.getByRole('button', { name: 'Reset', exact: true });
  const difference = async (frame: Buffer) => changedPixels(page, frame, await canvas.screenshot());

  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  const bare = await canvas.screenshot();

  await toggle.check();
  await expect.poll(() => difference(bare)).toBeGreaterThan(1000);
  const lit = await canvas.screenshot();

  for (const name of ['Glow width', 'Intensity']) {
    await page.getByRole('slider', { name }).press('Home');
    await expect.poll(() => difference(bare)).toBe(0);
    await reset.click();
    await expect.poll(() => difference(lit)).toBe(0);
  }

  await page.getByRole('slider', { name: 'Softness' }).press('Home');
  await expect.poll(() => difference(lit)).toBeGreaterThan(1000);
  await expect.poll(() => difference(bare)).toBeGreaterThan(1000);
  await toggle.uncheck();
  await expect.poll(() => difference(bare)).toBe(0);
});

test('the plum rim adds light without obscuring the background', async ({ page }) => {
  await page.goto('/dev/lines?path=noise&front=last');
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('checkbox', { name: 'Background' }).check();
  await expect.poll(async () => (await readCanvasPixels(page)).rgb(60, 50)[0]).toBeGreaterThan(50);
  const bare = await readCanvasPixels(page);

  await page.getByRole('checkbox', { name: 'Edge glow' }).check();
  const lit = await readCanvasPixels(page);
  let brightest = 0;
  let darkest = 0;

  for (let y = 0; y < bare.height; y += 5) {
    for (let x = 0; x < bare.width; x += 5) {
      const before = bare.rgb(x, y);
      const after = lit.rgb(x, y);
      const gain = after[0] + after[1] + after[2] - before[0] - before[1] - before[2];

      brightest = Math.max(brightest, gain);
      darkest = Math.min(darkest, gain);
    }
  }

  expect(brightest).toBeGreaterThan(50);
  expect(darkest).toBeGreaterThanOrEqual(-3);
});

test('Voronoi keeps its rims continuous across shared edges and junctions', async ({ page }) => {
  await page.goto('/dev/lines?view=voronoi&glow=1');
  await expect(page.locator('canvas').first()).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('slider', { name: 'Irregularity' }).press('Home');
  await page.getByRole('slider', { name: 'Drift' }).press('Home');
  const toggle = page.getByRole('checkbox', { name: 'Edge glow' });
  const lit = await readCanvasPixels(page);

  await toggle.uncheck();
  const bare = await readCanvasPixels(page);
  const center = Math.floor(bare.width / 2);
  const junction = Math.floor(bare.height / 2);
  const gain = (x: number, y: number) => lit.rgb(x, y)[2] - bare.rgb(x, y)[2];

  for (const x of [center - 1, center]) {
    expect(gain(x, junction)).toBeGreaterThan(70);
    expect(gain(x, junction + 24)).toBeGreaterThan(70);
  }

  expect(Math.abs(gain(center + 24, junction + 24))).toBeLessThan(3);
});

test('Voronoi and the bands share glow settings and the paused frame', async ({ page }) => {
  await page.goto('/dev/lines?view=voronoi');
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const width = page.getByRole('slider', { name: 'Glow width' });
  const difference = async (frame: Buffer) => changedPixels(page, frame, await canvas.screenshot());

  await expect(canvas).toBeVisible();
  await button('Pause').click();
  await width.press('End');
  const filled = await canvas.screenshot();

  await button('Outlines').click();
  await expect.poll(() => difference(filled)).toBeGreaterThan(1000);
  const outlines = await canvas.screenshot();

  await button('Wave').click();
  await expect(width).toHaveValue('8');
  await expect.poll(() => difference(outlines)).toBeGreaterThan(1000);
  await button('Voronoi').click();
  await expect(button('Outlines')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => difference(outlines)).toBe(0);

  await button('Reset').click();
  await expect(button('Filled')).toHaveAttribute('aria-pressed', 'true');
  await expect(width).toHaveValue('2');
  const paused = await canvas.screenshot();

  await button('Resume').click();
  await expect.poll(() => difference(paused), { timeout: 20_000 }).toBeGreaterThan(500);
});

test('lighting isolates the cyan rim from the wider Bloom halo', async ({ page }) => {
  const capture = async (look: string) => {
    await page.goto(`/dev/lines/compare?look=${look}&visualTest=1&phaseTime=0`);
    await waitForShader(page);

    return readCanvasPixels(page);
  };

  const bare = await capture('bare');
  const edge = await capture('edge');
  const bloom = await capture('bloom');
  const both = await capture('both');
  const { x, top } = cyanBoundary(bare);
  const gain = (frame: CanvasPixels, offset: number) =>
    frame.rgb(x, top + offset)[1] - bare.rgb(x, top + offset)[1];

  expect(top).toBeGreaterThan(60);
  expect(gain(edge, -2)).toBeGreaterThan(60);
  expect(gain(edge, -24)).toBeLessThan(3);
  expect(gain(bloom, -24)).toBeGreaterThan(10);
  expect(gain(both, -2)).toBeGreaterThan(gain(bloom, -2) + 20);
  expect(gain(both, -24)).toBeGreaterThan(10);
});

test('lighting switches back to the same paused frame after Bloom and the original', async ({
  page,
}) => {
  await page.goto('/dev/lines/compare?look=edge');
  const canvas = page.locator('canvas').first();
  const button = (name: string) => page.getByRole('button', { name, exact: true });

  await expect(canvas).toBeVisible();
  await button('Pause').click();
  const edge = await canvas.screenshot();
  const difference = async () => changedPixels(page, edge, await canvas.screenshot());

  const strength = page.getByRole('slider', { name: 'Bloom strength' });

  await expect(strength).toBeDisabled();
  await button('Both').click();
  await expect.poll(difference).toBeGreaterThan(1000);
  const both = await canvas.screenshot();

  await strength.press('Home');
  await expect.poll(difference).toBe(0);
  await button('Reset').click();
  await expect.poll(async () => changedPixels(page, both, await canvas.screenshot())).toBe(0);

  for (const name of ['Original', 'Bloom', 'Bare']) {
    await button(name).click();
    await expect.poll(difference).toBeGreaterThan(1000);
    await button('Edge Glow').click();
    await expect.poll(difference).toBe(0);
  }
});

test('paused bands clear the background when it is removed', async ({ page }) => {
  await page.goto('/dev/lines');
  const canvas = page.locator('canvas').first();
  const background = page.getByRole('checkbox', { name: 'Background' });

  await expect(canvas).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  const bare = await canvas.screenshot();
  const difference = async () => changedPixels(page, bare, await canvas.screenshot());

  await background.check();
  await expect.poll(difference).toBeGreaterThan(1000);
  await background.uncheck();
  await expect.poll(difference).toBe(0);
});
