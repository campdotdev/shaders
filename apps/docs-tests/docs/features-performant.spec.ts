import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

test.use({ launchOptions: { args: ['--disable-webgl'] } });

const featuresList = (page: Page) =>
  page.getByRole('list', { name: 'We’ll handle the complex stuff' });

const performantCard = (page: Page) =>
  featuresList(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: 'Performant' }) });

const illustration = (card: Locator) =>
  card.locator('[aria-hidden="true"]').filter({ has: card.page().locator('[data-band]') });

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await featuresList(page).evaluate(async (list) => {
    const section = list.closest('section')!;
    const nextFrames = () =>
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    section.scrollIntoView({ block: 'center' });
    await nextFrames();
    section.scrollIntoView({ block: 'center' });
  });
}

async function leave(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
}

interface BandFrame {
  showing: number;
  places: number;
}

interface BandRecord {
  all: () => Promise<BandFrame[]>;
  now: () => Promise<BandFrame>;
}

async function recordBand(card: Locator): Promise<BandRecord> {
  await card.evaluate((cardElement) => {
    const frames: BandFrame[] = [];
    const lanes = [...cardElement.querySelector('[data-band]')!.children];
    const measure = () => {
      const styles = lanes.map((lane) => getComputedStyle(lane));

      frames.push({
        showing: styles.filter((style) => Number(style.opacity) > 0).length,
        places: styles.reduce((sum, style) => sum + new DOMMatrix(style.transform).m42, 0),
      });
      requestAnimationFrame(measure);
    };

    (window as unknown as { bandFrames: BandFrame[] }).bandFrames = frames;
    measure();
  });

  const all = () =>
    card.page().evaluate(() => (window as unknown as { bandFrames: BandFrame[] }).bandFrames);

  return { all, now: async () => (await all()).at(-1)! };
}

const bandSize = (card: Locator) => card.locator('[data-band] > *').count();

const glowStrength = (card: Locator) =>
  card.locator('[data-halo]').evaluate((halo) => Number(getComputedStyle(halo).opacity));

async function screenshotIllustration(card: Locator): Promise<Buffer> {
  const box = (await illustration(card).boundingBox())!;

  return card.page().screenshot({
    clip: { x: box.x + 1, y: box.y + 1, width: box.width - 2, height: box.height - 2 },
  });
}

function expectStillThroughout(frames: BandFrame[]): void {
  expect(frames.length).toBeGreaterThan(0);
  expect(frames.filter((frame) => frame.showing > 0)).toEqual([]);
}

test('a hover plays the story, which runs dry after the pointer leaves', async ({ page }) => {
  await open(page);

  const card = performantCard(page);
  const stillFrame = await screenshotIllustration(card);
  const band = await recordBand(card);

  expect((await band.now()).showing).toBe(0);

  await card.hover();
  await expect.poll(async () => (await band.now()).showing).toBeGreaterThan(0);

  const framesBeforeLeaving = (await band.all()).length;

  await leave(page);
  await expect.poll(async () => (await band.now()).showing).toBe(0);

  const ending = (await band.all()).slice(framesBeforeLeaving);
  const stillShowing = ending.filter((frame) => frame.showing > 0);

  expect(new Set(stillShowing.map((frame) => frame.places)).size).toBeGreaterThan(1);

  const afterTheStory = await recordBand(card);

  await page.waitForTimeout(1_000);
  expectStillThroughout(await afterTheStory.all());
  expect(await screenshotIllustration(card)).toEqual(stillFrame);
});

test('a hover during the ending lets the band run dry before it plays again', async ({ page }) => {
  await open(page);

  const card = performantCard(page);
  const band = await recordBand(card);
  const filled = await bandSize(card);

  await card.hover();
  await expect.poll(async () => (await band.now()).showing).toBe(filled);

  const framesBeforeLeaving = (await band.all()).length;

  await leave(page);
  await card.hover();
  expect((await band.now()).showing).toBeGreaterThan(0);

  const ranDryThenPlayed = async () => {
    const since = (await band.all()).slice(framesBeforeLeaving);
    const dry = since.findIndex((frame) => frame.showing === 0);

    return dry >= 0 && since.slice(dry).some((frame) => frame.showing > 0);
  };

  await expect.poll(ranDryThenPlayed).toBe(true);

  const since = (await band.all()).slice(framesBeforeLeaving);
  const draining = since.slice(
    0,
    since.findIndex((frame) => frame.showing === 0),
  );

  expect(draining.some((frame) => frame.showing > 0 && frame.showing < filled)).toBe(true);
  draining.forEach((frame, index) => {
    expect(frame.showing).toBeLessThanOrEqual(draining[index - 1]?.showing ?? filled);
  });
});

test('the story keeps going while the pointer stays', async ({ page }) => {
  await open(page);

  const card = performantCard(page);
  const band = await recordBand(card);

  await card.hover();
  await expect.poll(async () => (await band.now()).showing).toBeGreaterThan(0);
  await page.waitForTimeout(3_000);

  const before = await band.now();

  await expect.poll(async () => (await band.now()).places).not.toBe(before.places);
  expect((await band.now()).showing).toBeGreaterThan(0);
});

test('a hover brings the glow up to full while the pointer stays', async ({ page }) => {
  await open(page);

  const card = performantCard(page);

  expect(await glowStrength(card)).toBeLessThan(1);

  await card.hover();
  await expect.poll(() => glowStrength(card)).toBe(1);
});

test.describe('on a touch device', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('a hover or a tap leaves the card on its still frame', async ({ page }) => {
    await open(page);

    const card = performantCard(page);
    const stillFrame = await screenshotIllustration(card);
    const band = await recordBand(card);

    await card.hover();
    await card.tap();
    await page.waitForTimeout(1_000);

    expectStillThroughout(await band.all());
    expect(await screenshotIllustration(card)).toEqual(stillFrame);
  });
});

test.describe('on a touch-screen laptop', () => {
  test.use({ hasTouch: true });

  test('a tap leaves the card on its still frame, and a mouse hover plays it', async ({ page }) => {
    await page.addInitScript(() => {
      const matchMedia = window.matchMedia.bind(window);

      window.matchMedia = (query) =>
        matchMedia(query === '(hover: hover) and (pointer: fine)' ? 'all' : query);
    });
    await open(page);

    const card = performantCard(page);
    const band = await recordBand(card);

    await card.tap();
    await page.waitForTimeout(1_000);
    expectStillThroughout(await band.all());

    await card.hover();
    await expect.poll(async () => (await band.now()).showing).toBeGreaterThan(0);
  });
});

test.describe('under reduced motion', () => {
  test('a hover leaves the card on its still frame', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);

    const card = performantCard(page);
    const stillFrame = await screenshotIllustration(card);
    const band = await recordBand(card);

    await card.hover();
    await page.waitForTimeout(1_000);

    expectStillThroughout(await band.all());
    expect(await screenshotIllustration(card)).toEqual(stillFrame);
  });
});
