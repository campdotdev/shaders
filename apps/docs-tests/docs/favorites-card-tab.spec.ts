import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

test.use({ launchOptions: { args: ['--disable-webgl'] } });

const SHORT_NAMES = ['Simplex', 'Mesh', 'Waves', 'Voronoi', 'Dither', 'God Rays', 'LED Wall'];

const favoritesList = (page: Page) =>
  page.getByRole('list', { name: 'Add some fun to your website' });

const favorites = (page: Page) => favoritesList(page).getByRole('link');

const heading = (page: Page) => page.getByRole('heading', { name: 'Add some fun to your website' });

const cardTab = (favorite: Locator) => favorite.locator('[data-card-tab]');

const cardWindow = (favorite: Locator) => favorite.getByRole('img').locator('xpath=..');

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await favoritesList(page).evaluate(async (list) => {
    const section = list.closest('section')!;
    const nextFrames = () =>
      new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    section.scrollIntoView({ block: 'start' });
    await nextFrames();
    section.scrollIntoView({ block: 'start' });
  });
}

async function expectOnTheEdge(favorite: Locator): Promise<void> {
  await expect
    .poll(async () => {
      const [tabBox, windowBox] = [
        await cardTab(favorite).boundingBox(),
        await cardWindow(favorite).boundingBox(),
      ];

      return tabBox && windowBox
        ? Math.round(tabBox.x + tabBox.width - (windowBox.x + windowBox.width))
        : null;
    })
    .toBe(0);
}

const LONGEST_SHORT_NAME = 60;

async function recordCardTabTransforms(favorite: Locator): Promise<() => Promise<string[]>> {
  await favorite.evaluate((link) => {
    const seen = new Set<string>();

    (window as unknown as { cardTabTransforms: Set<string> }).cardTabTransforms = seen;
    new MutationObserver(() => {
      const tab = link.querySelector('[data-card-tab]');

      if (tab) seen.add(getComputedStyle(tab).transform);
    }).observe(link, { attributes: true, childList: true, subtree: true });
  });

  return () =>
    favorite
      .page()
      .evaluate(() => [
        ...(window as unknown as { cardTabTransforms: Set<string> }).cardTabTransforms,
      ]);
}

test('hovering a favorite slides its card tab in with its short name, and leaving hides it', async ({
  page,
}) => {
  await open(page);

  const favorite = favorites(page).first();

  await expect(cardTab(favorite)).toBeHidden();

  const readTransforms = await recordCardTabTransforms(favorite);

  await favorite.hover();

  await expect(cardTab(favorite)).toBeVisible();
  await expect(cardTab(favorite)).toHaveText('Simplex');
  await expectOnTheEdge(favorite);
  expect((await readTransforms()).length).toBeGreaterThan(1);
  await expect(favorite).toHaveAccessibleName('Simplex Noise');

  await heading(page).hover();
  await expect(cardTab(favorite)).toBeHidden();
});

test('tabbing to a favorite shows its card tab, and tabbing on hides it', async ({ page }) => {
  await open(page);

  const [first, second] = await favorites(page).all();

  await first!.focus();
  await page.keyboard.press('Tab');
  await expect(second!).toBeFocused();

  await expect(cardTab(second!)).toBeVisible();
  await expect(cardTab(second!)).toHaveText('Mesh');
  await expectOnTheEdge(second!);
  await expect(cardTab(first!)).toBeHidden();

  await page.keyboard.press('Tab');
  await expect(cardTab(second!)).toBeHidden();
});

test('each favorite shows its own short name, one at a time, inside the swell', async ({
  page,
}) => {
  await open(page);

  const links = await favorites(page).all();

  expect(links).toHaveLength(SHORT_NAMES.length);

  for (const [index, link] of links.entries()) {
    await link.hover();
    await expect(cardTab(link)).toHaveText(SHORT_NAMES[index]!);
    await expect(favoritesList(page).locator('[data-card-tab]:visible')).toHaveCount(1);
    await expect(cardTab(link)).toBeVisible();

    const nameBox = await cardTab(link).locator('span').boundingBox();

    expect(nameBox!.height).toBeLessThanOrEqual(LONGEST_SHORT_NAME);
  }
});

test.describe('on a narrow desktop', () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test('the card tab fits inside its window', async ({ page }) => {
    await open(page);

    const favorite = favorites(page).first();

    await favorite.hover();
    await expect(cardTab(favorite)).toBeVisible();
    await expectOnTheEdge(favorite);

    const [tabBox, windowBox] = [
      (await cardTab(favorite).boundingBox())!,
      (await cardWindow(favorite).boundingBox())!,
    ];

    expect(tabBox.y).toBeGreaterThanOrEqual(windowBox.y);
    expect(tabBox.y + tabBox.height).toBeLessThanOrEqual(windowBox.y + windowBox.height);
  });
});

test.describe('on a touch device', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('no favorite shows a card tab', async ({ page }) => {
    await open(page);

    const favorite = favorites(page).first();

    await page.evaluate(() =>
      document.addEventListener('click', (event) => event.preventDefault(), { capture: true }),
    );
    await favorite.hover();
    await favorite.focus();
    await favorite.tap();
    await page.waitForTimeout(1_000);

    await expect(favoritesList(page).locator('[data-card-tab]:visible')).toHaveCount(0);
  });
});

test.describe('under reduced motion', () => {
  test('the card tab appears and leaves in place, with no change to its transform', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);

    const favorite = favorites(page).first();
    const readTransforms = await recordCardTabTransforms(favorite);

    await favorite.hover();

    await expect(cardTab(favorite)).toBeVisible();
    await expect(cardTab(favorite)).toHaveCSS('opacity', '1');
    await expectOnTheEdge(favorite);

    await heading(page).hover();
    await expect(cardTab(favorite)).toBeHidden();

    expect(await readTransforms()).toEqual(['none']);
  });
});
