import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ launchOptions: { args: ['--disable-webgl'] } });

const WIDE_CONTAINER = 1280 - 2 * 32;

const scene = (page: Page) => page.locator('[data-home-hero]');

const panel = (page: Page) => page.getByRole('group', { name: 'Shader controls' });

const speed = (page: Page) => panel(page).getByRole('slider', { name: 'Speed' });

const frame = (page: Page) => scene(page).locator('xpath=..');

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
}

async function scrollToLanded(page: Page): Promise<void> {
  await page.evaluate(() => {
    const track = document.querySelector<HTMLElement>('[data-pinned]')!;
    const pin = track.firstElementChild as HTMLElement;
    const top = track.getBoundingClientRect().top + window.scrollY;

    window.scrollTo(0, top + track.offsetHeight - pin.offsetHeight);
  });
}

async function box(page: Page, locator: ReturnType<typeof scene>) {
  const found = await locator.boundingBox();

  expect(found).not.toBeNull();

  return found!;
}

test.describe('on a wide window', () => {
  test('the hero starts full width, with the panel out of view', async ({ page }) => {
    await open(page);

    await expect(page.locator('[data-pinned]')).toHaveAttribute('data-pinned', 'true');
    expect((await box(page, frame(page))).width).toBeCloseTo(WIDE_CONTAINER, 0);
    await expect(panel(page)).not.toBeInViewport();
  });

  test('scrolled through the pin, the panel sits beside the scene and its controls work', async ({
    page,
  }) => {
    await open(page);
    await scrollToLanded(page);

    await expect(panel(page)).toBeInViewport();
    await expect
      .poll(async () => {
        const [sceneBox, panelBox] = [await box(page, scene(page)), await box(page, panel(page))];

        return {
          beside: panelBox.x >= sceneBox.x + sceneBox.width,
          top: Math.round(panelBox.y - sceneBox.y),
          shape: Math.round((sceneBox.width / sceneBox.height) * 100) / 100,
        };
      })
      .toEqual({ beside: true, top: 0, shape: 1.5 });

    await speed(page).focus();
    await page.keyboard.press('ArrowRight');
    await expect(speed(page)).toHaveAttribute('aria-valuenow', '1.01');
  });

  test('scrolling back up returns the full-width hero', async ({ page }) => {
    await open(page);
    await scrollToLanded(page);
    await expect(panel(page)).toBeInViewport();

    await page.evaluate(() => window.scrollTo(0, 0));

    await expect
      .poll(async () => Math.round((await box(page, frame(page))).width))
      .toBe(WIDE_CONTAINER);
    await expect(panel(page)).not.toBeInViewport();
  });

  test('tabbing into the panel scrolls to the finished demo', async ({ page }) => {
    await open(page);

    await page.getByRole('link', { name: 'Get started' }).focus();
    await page.keyboard.press('Tab');

    expect(
      await panel(page).evaluate((group) => {
        const focused = document.activeElement;

        return focused !== null && (group.contains(focused) || focused.contains(group));
      }),
    ).toBe(true);
    await expect(panel(page)).toBeInViewport();
  });

  test('reloading resets the demo to Aurora’s defaults', async ({ page }) => {
    await open(page);
    await scrollToLanded(page);
    await speed(page).focus();
    await page.keyboard.press('ArrowRight');
    await expect(speed(page)).toHaveAttribute('aria-valuenow', '1.01');

    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-pinned]')).toHaveAttribute('data-pinned', 'true');

    await expect(speed(page)).toHaveAttribute('aria-valuenow', '1');
  });

  for (const height of [720, 500]) {
    test(`at ${height}px tall, the favorites are in place once the demo lands`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height });
      await open(page);
      await scrollToLanded(page);
      await page.mouse.wheel(0, 400);

      const favorite = page
        .getByRole('list', { name: 'Add some fun to your website' })
        .getByRole('link')
        .first();

      await expect(favorite).toBeInViewport();
      await expect
        .poll(() =>
          favorite.evaluate((link) => {
            const item = link.closest('li')!;

            return `${getComputedStyle(item).transform} ${item.style.maskImage || 'none'}`;
          }),
        )
        .toBe('none none');
    });
  }
});

async function expectScrollsWithPage(page: Page): Promise<void> {
  const before = (await box(page, scene(page))).y;

  await page.evaluate(() => window.scrollBy(0, 200));
  await expect.poll(async () => Math.round(before - (await box(page, scene(page))).y)).toBe(200);
}

test.describe('at 390px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the demo stacks, with no pin and no sideways scroll', async ({ page }) => {
    await open(page);

    await expect(page.locator('[data-pinned]')).toHaveAttribute('data-pinned', 'false');
    const [sceneBox, panelBox] = [await box(page, scene(page)), await box(page, panel(page))];

    expect(Math.round((sceneBox.width / sceneBox.height) * 100) / 100).toBe(1.5);
    expect(panelBox.y).toBeGreaterThanOrEqual(sceneBox.y + sceneBox.height);
    expect(Math.round(panelBox.x)).toBe(Math.round(sceneBox.x));
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await expectScrollsWithPage(page);

    await speed(page).focus();
    await page.keyboard.press('ArrowRight');
    await expect(speed(page)).toHaveAttribute('aria-valuenow', '1.01');
  });
});

test.describe('under reduced motion', () => {
  test('the demo renders directly, with no pin', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);

    await expect(page.locator('[data-pinned]')).toHaveAttribute('data-pinned', 'false');
    const [sceneBox, panelBox] = [await box(page, scene(page)), await box(page, panel(page))];

    expect(Math.round((sceneBox.width / sceneBox.height) * 100) / 100).toBe(1.5);
    expect(panelBox.x).toBeGreaterThanOrEqual(sceneBox.x + sceneBox.width);
    await expectScrollsWithPage(page);
  });
});
