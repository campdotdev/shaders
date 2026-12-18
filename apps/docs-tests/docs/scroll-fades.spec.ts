import { expect, test } from '@playwright/test';

test.describe('the control panel', () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test('fades whichever edge has controls past it', async ({ page }) => {
    await page.goto('/components/wave-lines');
    await page.waitForLoadState('networkidle');

    const scrollArea = page.locator('main aside > div');
    const viewport = scrollArea.locator(':scope > div').first();
    const fadeStart = scrollArea.locator('[data-scroll-fade="start"]');
    const fadeEnd = scrollArea.locator('[data-scroll-fade="end"]');

    await expect(fadeStart).toHaveCSS('opacity', '0');
    await expect(fadeEnd).toHaveCSS('opacity', '1');

    await viewport.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));

    await expect(fadeStart).toHaveCSS('opacity', '1');
    await expect(fadeEnd).toHaveCSS('opacity', '0');
  });

  test('starts its top fade under the sticky title row', async ({ page }) => {
    await page.goto('/components/wave-lines');
    await page.waitForLoadState('networkidle');

    const scrollArea = page.locator('main aside > div');
    const viewport = scrollArea.locator(':scope > div').first();
    const fadeStart = scrollArea.locator('[data-scroll-fade="start"]');
    const titleRow = page
      .getByRole('group', { name: 'Shader controls' })
      .locator(':scope > div')
      .first();

    await viewport.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
    await expect(fadeStart).toHaveCSS('opacity', '1');

    const rowBox = (await titleRow.boundingBox())!;
    const fadeBox = (await fadeStart.boundingBox())!;

    expect(fadeBox.y).toBeCloseTo(rowBox.y + rowBox.height, 0);
  });
});

test.describe('the search results', () => {
  const SEARCH_PAGE = '/getting-started';

  test('fade whichever edge has results past it', async ({ page }) => {
    await page.goto(SEARCH_PAGE);
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: 'Open search' }).click();
    await page.getByRole('combobox', { name: 'Search query' }).fill('shader');

    const panel = page.getByRole('dialog', { name: 'Search', exact: true });

    await expect(panel.getByRole('option').first()).toBeVisible();

    const scrollArea = panel.locator('div[class*="search_resultsScroller"]');
    const viewport = scrollArea.locator(':scope > div').first();
    const fadeStart = scrollArea.locator('[data-scroll-fade="start"]');
    const fadeEnd = scrollArea.locator('[data-scroll-fade="end"]');

    await expect(fadeStart).toHaveCSS('opacity', '0');
    await expect(fadeEnd).toHaveCSS('opacity', '1');

    await viewport.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));

    await expect(fadeStart).toHaveCSS('opacity', '1');
    await expect(fadeEnd).toHaveCSS('opacity', '0');
  });

  test('keeps the keyboard-selected result clear of visible fades', async ({ page }) => {
    await page.goto(SEARCH_PAGE);
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: 'Open search' }).click();
    const input = page.getByRole('combobox', { name: 'Search query' });

    await input.fill('shader');

    const panel = page.getByRole('dialog', { name: 'Search', exact: true });
    const options = panel.getByRole('option');
    const selectedOption = panel.locator('[role="option"][aria-selected="true"]');
    const scrollArea = panel.locator('div[class*="search_resultsScroller"]');
    const fadeStart = scrollArea.locator('[data-scroll-fade="start"]');
    const fadeEnd = scrollArea.locator('[data-scroll-fade="end"]');

    await expect(options.first()).toBeVisible();
    expect(await options.count()).toBeGreaterThan(8);

    for (let index = 0; index < 7; index += 1) await input.press('ArrowDown');

    await expect(fadeEnd).toHaveCSS('opacity', '1');

    let selectedBox = (await selectedOption.boundingBox())!;
    const endFadeBox = (await fadeEnd.boundingBox())!;

    expect(selectedBox.y + selectedBox.height).toBeLessThanOrEqual(endFadeBox.y + 1);

    for (let index = 0; index < 3; index += 1) await input.press('ArrowUp');

    await expect(fadeStart).toHaveCSS('opacity', '1');

    selectedBox = (await selectedOption.boundingBox())!;
    const startFadeBox = (await fadeStart.boundingBox())!;

    expect(selectedBox.y).toBeGreaterThanOrEqual(startFadeBox.y + startFadeBox.height - 1);
  });

  test('leaves the list still when the pointer hovers a row under a fade', async ({ page }) => {
    await page.goto(SEARCH_PAGE);
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: 'Open search' }).click();
    await page.getByRole('combobox', { name: 'Search query' }).fill('shader');

    const panel = page.getByRole('dialog', { name: 'Search', exact: true });
    const selectedOption = panel.locator('[role="option"][aria-selected="true"]');
    const scrollArea = panel.locator('div[class*="search_resultsScroller"]');
    const viewport = scrollArea.locator(':scope > div').first();
    const fadeEnd = scrollArea.locator('[data-scroll-fade="end"]');

    await expect(panel.getByRole('option').first()).toBeVisible();
    await expect(fadeEnd).toHaveCSS('opacity', '1');

    const fadeBox = (await fadeEnd.boundingBox())!;
    const pointerX = fadeBox.x + fadeBox.width / 2;
    const pointerY = fadeBox.y + fadeBox.height / 2;
    const scrollTopBefore = await viewport.evaluate((element) => element.scrollTop);

    await page.mouse.move(pointerX, pointerY);

    const selectedBox = (await selectedOption.boundingBox())!;

    expect(pointerY).toBeGreaterThanOrEqual(selectedBox.y);
    expect(pointerY).toBeLessThanOrEqual(selectedBox.y + selectedBox.height);
    await page.waitForTimeout(200);
    expect(await viewport.evaluate((element) => element.scrollTop)).toBe(scrollTopBefore);
  });
});

test.describe('the nav dropdown', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('fades whichever edge has rows past it', async ({ page }) => {
    await page.goto('/components/aurora');
    await page.waitForLoadState('networkidle');

    await page.getByRole('button', { name: 'Aurora' }).click();

    const scrollArea = page.locator('div[class*="docs-nav-dropdown_body"] > div');
    const viewport = scrollArea.locator(':scope > div').first();
    const fadeStart = scrollArea.locator('[data-scroll-fade="start"]');
    const fadeEnd = scrollArea.locator('[data-scroll-fade="end"]');

    await viewport.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));

    await expect(fadeStart).toHaveCSS('opacity', '1');
    await expect(fadeEnd).toHaveCSS('opacity', '0');

    await viewport.evaluate((element) => element.scrollTo({ top: 0 }));

    await expect(fadeStart).toHaveCSS('opacity', '0');
    await expect(fadeEnd).toHaveCSS('opacity', '1');
  });
});
