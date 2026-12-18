import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

test.use({ launchOptions: { args: ['--enable-unsafe-webgpu'] } });

const favoritesList = (page: Page) =>
  page.getByRole('list', { name: 'Add some fun to your website' });

const favorites = (page: Page) => favoritesList(page).getByRole('link');

const poster = (favorite: Locator) => favorite.getByRole('img');

const scene = (favorite: Locator) => favorite.locator('[data-scene]');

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

async function trackMostMatching(page: Page, selector: string): Promise<() => Promise<number>> {
  await favoritesList(page).evaluate((list, matching) => {
    const tracked = window as unknown as { mostMatching: number };
    const count = () => list.querySelectorAll(matching).length;

    tracked.mostMatching = count();
    new MutationObserver(() => {
      tracked.mostMatching = Math.max(tracked.mostMatching, count());
    }).observe(list, { attributes: true, childList: true, subtree: true });
  }, selector);

  return () => page.evaluate(() => (window as unknown as { mostMatching: number }).mostMatching);
}

const PLAYING_SCENE = '[data-scene]:not([data-paused])';

async function recordCanvasMount(favorite: Locator): Promise<() => Promise<unknown>> {
  await favorite.evaluate((link) => {
    const tracked = window as unknown as { canvasMount?: unknown };

    new MutationObserver((_mutations, observer) => {
      if (!link.querySelector('canvas')) return;
      observer.disconnect();
      tracked.canvasMount = {
        scene: link.querySelector('[data-scene]')?.getAttribute('data-scene'),
        posterOpacity: getComputedStyle(link.querySelector('img')!).opacity,
      };
    }).observe(link, { childList: true, subtree: true });
  });

  return () =>
    favorite.page().evaluate(() => (window as unknown as { canvasMount?: unknown }).canvasMount);
}

test('hovering a favorite mounts its scene behind the poster until the first frame', async ({
  page,
}) => {
  await open(page);

  const favorite = favorites(page).first();

  await expect(favorite.locator('canvas')).toHaveCount(0);

  const readCanvasMount = await recordCanvasMount(favorite);

  await favorite.hover();

  await expect(favorite.locator('canvas')).toHaveCount(1);
  expect(await readCanvasMount()).toEqual({ scene: 'loading', posterOpacity: '1' });

  await expect(scene(favorite)).toHaveAttribute('data-scene', 'painted', { timeout: 30_000 });
  await expect(poster(favorite)).toHaveCSS('opacity', '0');
  await expect(favorite).toHaveAccessibleName('Simplex Noise');
});

test('focusing a favorite mounts its scene behind the poster until the first frame', async ({
  page,
}) => {
  await open(page);

  const favorite = favorites(page).nth(1);
  const readCanvasMount = await recordCanvasMount(favorite);

  await favorite.focus();

  await expect(favorite.locator('canvas')).toHaveCount(1);
  expect(await readCanvasMount()).toEqual({ scene: 'loading', posterOpacity: '1' });
  await expect(scene(favorite)).toHaveAttribute('data-scene', 'painted', { timeout: 30_000 });
  await expect(poster(favorite)).toHaveCSS('opacity', '0');
});

test.describe('at the mock’s 1728px width', () => {
  test.use({ viewport: { width: 1728, height: 1117 } });

  test('a favorite’s scene renders at its window’s size, with no scale', async ({ page }) => {
    await open(page);

    const favorite = favorites(page).first();

    await favorite.hover();
    await expect(scene(favorite)).toHaveCSS('scale', '1');
    expect(
      await scene(favorite).evaluate((sceneLayer: HTMLElement) => ({
        scene: [sceneLayer.offsetWidth, sceneLayer.offsetHeight],
        sceneWindow: [
          sceneLayer.parentElement!.clientWidth,
          sceneLayer.parentElement!.clientHeight,
        ],
      })),
    ).toEqual({ scene: [320, 233], sceneWindow: [320, 233] });
  });
});

test('leaving a favorite pauses its scene, and coming back resumes the same one', async ({
  page,
}) => {
  await open(page);

  const favorite = favorites(page).first();

  await favorite.hover();
  await expect(scene(favorite)).toHaveAttribute('data-scene', 'painted', { timeout: 30_000 });
  await expect(scene(favorite)).not.toHaveAttribute('data-paused');
  await favorite.locator('canvas').evaluate((canvas) => {
    canvas.dataset.firstMount = 'true';
  });

  await page.getByRole('heading', { name: 'Add some fun to your website' }).hover();
  await expect(scene(favorite)).toHaveAttribute('data-paused');
  await expect(favorite.locator('canvas')).toHaveCount(1);

  await favorite.hover();
  await expect(scene(favorite)).not.toHaveAttribute('data-paused');
  await expect(favorite.locator('canvas[data-first-mount]')).toHaveCount(1);
});

test('a favorite that loses keyboard focus pauses its scene', async ({ page }) => {
  await open(page);

  const favorite = favorites(page).nth(1);

  await favorite.focus();
  await expect(scene(favorite)).toHaveAttribute('data-scene', 'painted', { timeout: 30_000 });
  await favorite.blur();

  await expect(scene(favorite)).toHaveAttribute('data-paused');
});

test('one favorite plays at a time, and the ones before it stay paused, not posters', async ({
  page,
}) => {
  await open(page);

  const readMostPlaying = await trackMostMatching(page, PLAYING_SCENE);
  const links = await favorites(page).all();
  const [first, second] = links;

  await first!.hover();
  await expect(scene(first!)).toHaveAttribute('data-scene', 'painted', { timeout: 30_000 });
  await second!.hover();
  await expect(second!.locator('canvas')).toHaveCount(1);
  await expect(scene(first!)).toHaveAttribute('data-paused');
  await expect(first!.locator('canvas')).toHaveCount(1);
  await expect(poster(first!)).toHaveCSS('opacity', '0');

  for (const link of links) await link.hover();
  for (const link of links.slice(0, 3)) await link.focus();

  await expect(favoritesList(page).locator('canvas')).toHaveCount(links.length);
  await expect(favoritesList(page).locator(PLAYING_SCENE)).toHaveCount(1);
  await expect(scene(links[2]!)).not.toHaveAttribute('data-paused');
  expect(await readMostPlaying()).toBe(1);
});

test('when the playing favorite loses focus, the one under the pointer plays', async ({ page }) => {
  await open(page);

  const [hovered, focused] = await favorites(page).all();

  await hovered!.hover();
  await focused!.focus();
  await expect(scene(focused!)).not.toHaveAttribute('data-paused');
  await expect(scene(hovered!)).toHaveAttribute('data-paused');

  await focused!.blur();
  await expect(scene(focused!)).toHaveAttribute('data-paused');
  await expect(scene(hovered!)).not.toHaveAttribute('data-paused');
});

test('the hero pauses while a favorite plays, and plays again once it is let go', async ({
  page,
}) => {
  await open(page);

  const hero = page.locator('[data-home-hero]');
  const favorite = favorites(page).first();

  await expect(hero).not.toHaveAttribute('data-paused');
  await favorite.hover();
  await expect(hero).toHaveAttribute('data-paused');

  await page.getByRole('heading', { name: 'Add some fun to your website' }).hover();
  await expect(hero).not.toHaveAttribute('data-paused');
});

test.describe('on a touch device', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('no favorite mounts a scene, and a tap opens the component page', async ({ page }) => {
    await open(page);

    const readMostCanvases = await trackMostMatching(page, 'canvas');
    const favorite = favorites(page).first();

    await favorite.hover();
    await favorite.focus();
    await page.waitForTimeout(1_000);
    expect(await readMostCanvases()).toBe(0);

    await favorite.tap();

    await expect(page).toHaveURL('/components/simplex-noise', { timeout: 30_000 });
  });
});

test.describe('on a touch-screen laptop', () => {
  test.use({ hasTouch: true });

  test('a tap never mounts a scene, and a mouse hover still does', async ({ page }) => {
    await page.addInitScript(() => {
      const matchMedia = window.matchMedia.bind(window);

      window.matchMedia = (query) =>
        matchMedia(query === '(hover: hover) and (pointer: fine)' ? 'all' : query);
    });
    await open(page);

    expect(
      await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches),
    ).toBe(true);

    const readMostCanvases = await trackMostMatching(page, 'canvas');
    const favorite = favorites(page).first();

    await page.evaluate(() =>
      document.addEventListener('click', (event) => event.preventDefault(), { capture: true }),
    );
    await favorite.tap();
    await expect(favorite).toBeFocused();
    await page.waitForTimeout(1_000);
    expect(await readMostCanvases()).toBe(0);

    await favorite.hover();
    await expect(favorite.locator('canvas')).toHaveCount(1);
  });
});
