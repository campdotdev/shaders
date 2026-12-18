import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

test.use({ launchOptions: { args: ['--disable-webgl'] } });

const featuresList = (page: Page) =>
  page.getByRole('list', { name: 'We’ll handle the complex stuff' });

const extensibleCard = (page: Page) =>
  featuresList(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: 'Extensible' }) });

const illustration = (card: Locator) =>
  card.locator('[aria-hidden="true"]').filter({ has: card.page().locator('[data-lines]') });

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

interface ScrollRecord {
  all: () => Promise<number[]>;
  now: () => Promise<number>;
}

async function recordScroll(card: Locator): Promise<ScrollRecord> {
  await card.evaluate((cardElement) => {
    const lines: number[] = [];
    const measure = () => {
      const column = cardElement.querySelector('[data-lines]')!;
      const lineHeight = column.firstElementChild!.getBoundingClientRect().height;

      lines.push(-new DOMMatrix(getComputedStyle(column).transform).m42 / lineHeight);
      requestAnimationFrame(measure);
    };

    (window as unknown as { scrolledLines: number[] }).scrolledLines = lines;
    measure();
  });

  const all = () =>
    card.page().evaluate(() => (window as unknown as { scrolledLines: number[] }).scrolledLines);

  return { all, now: async () => (await all()).at(-1)! };
}

async function screenshotIllustration(card: Locator): Promise<Buffer> {
  const box = (await illustration(card).boundingBox())!;

  return card.page().screenshot({
    clip: { x: box.x + 1, y: box.y + 1, width: box.width - 2, height: box.height - 2 },
  });
}

function expectStillThroughout(lines: number[]): void {
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.filter((scrolled) => scrolled !== 0)).toEqual([]);
}

test('a hover plays the story, which finishes after the pointer leaves', async ({ page }) => {
  await open(page);

  const card = extensibleCard(page);
  const stillFrame = await screenshotIllustration(card);
  const scroll = await recordScroll(card);

  await card.hover();
  await expect.poll(scroll.now).toBeGreaterThan(0.5);

  await leave(page);

  const whenLeft = await scroll.now();

  await expect.poll(scroll.now).toBeGreaterThan(whenLeft);
  await expect.poll(scroll.now).toBeCloseTo(0);

  const afterTheStory = await recordScroll(card);

  await page.waitForTimeout(1_000);
  expectStillThroughout(await afterTheStory.all());
  expect(await screenshotIllustration(card)).toEqual(stillFrame);
});

test('a hover during a play does not restart it', async ({ page }) => {
  await open(page);

  const card = extensibleCard(page);
  const scroll = await recordScroll(card);

  await card.hover();
  await expect.poll(scroll.now, { intervals: [50] }).toBeGreaterThan(1.5);

  const beforeLeaving = await scroll.now();
  const framesBeforeLeaving = (await scroll.all()).length;

  await leave(page);
  await card.hover();
  await page.waitForTimeout(200);

  const framesSince = (await scroll.all()).slice(framesBeforeLeaving);

  expect(Math.min(...framesSince)).toBeGreaterThanOrEqual(beforeLeaving);
});

test('the story keeps going while the pointer stays', async ({ page }) => {
  await open(page);

  const card = extensibleCard(page);
  const scroll = await recordScroll(card);

  await card.hover();

  await expect
    .poll(
      async () => {
        const lines = await scroll.all();
        const scrolled = lines.findIndex((scrolledLines) => scrolledLines > 0.5);
        const backAtStillFrame = lines.findIndex(
          (scrolledLines, index) => index > scrolled && scrolledLines < 0.05,
        );

        return (
          scrolled >= 0 &&
          backAtStillFrame >= 0 &&
          lines.some((scrolledLines, index) => index > backAtStillFrame && scrolledLines > 0.5)
        );
      },
      { timeout: 10_000 },
    )
    .toBe(true);
});

test.describe('on a touch device', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('a hover or a tap leaves the card on its still frame', async ({ page }) => {
    await open(page);

    const card = extensibleCard(page);
    const scroll = await recordScroll(card);

    await card.hover();
    await card.tap();
    await page.waitForTimeout(1_000);

    expectStillThroughout(await scroll.all());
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

    const card = extensibleCard(page);
    const scroll = await recordScroll(card);

    await card.tap();
    await page.waitForTimeout(1_000);
    expectStillThroughout(await scroll.all());

    await card.hover();
    await expect.poll(scroll.now).toBeGreaterThan(0.5);
  });
});

test.describe('under reduced motion', () => {
  test('a hover leaves the card on its still frame', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);

    const card = extensibleCard(page);
    const scroll = await recordScroll(card);

    await card.hover();
    await page.waitForTimeout(1_000);

    expectStillThroughout(await scroll.all());
  });
});
