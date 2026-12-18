import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const FAVORITES = [
  'simplex-noise',
  'mesh-gradient',
  'wave-lines',
  'voronoi',
  'dither',
  'god-rays',
  'led-wall',
];

interface FeatureCard {
  title: string;
  description: string;
  illustration: { src: string } | { text: string };
}

const FEATURE_CARDS: FeatureCard[] = [
  {
    title: 'Composable',
    description: 'Stack shaders in a single scene to build the exact effect you want.',
    illustration: { src: '/features/composable.png' },
  },
  {
    title: 'Performant',
    description: 'Reduce browser overhead for your users with WebGPU rendering.',
    illustration: { text: 'GPU' },
  },
  {
    title: 'Reactive',
    description: 'Bring shaders to life with animation, cursor, and scroll inputs.',
    illustration: { src: '/features/reactive.png' },
  },
  {
    title: 'Extensible',
    description: 'Write your own shaders with the same TSL primitives our components use.',
    illustration: { text: '<shaders>' },
  },
];

const FAVORITES_HEADING = 'Add some fun to your website';
const FEATURES_HEADING = 'We’ll handle the complex stuff';

const favoritesList = (page: Page) => page.getByRole('list', { name: FAVORITES_HEADING });

const favorites = (page: Page) => favoritesList(page).getByRole('link');

const featuresList = (page: Page) => page.getByRole('list', { name: FEATURES_HEADING });

const featureCards = (page: Page) => featuresList(page).getByRole('listitem');

async function open(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
}

async function statusOf(page: Page, href: string): Promise<number> {
  return page.evaluate(async (url) => (await fetch(url)).status, href);
}

test('the heading and description introduce the library', async ({ page }) => {
  await open(page);

  await expect(
    page.getByRole('heading', { level: 1, name: 'Shader components for the modern web' }),
  ).toBeVisible();
  await expect(
    page.getByText(
      'A growing library for React, written in Three.js Shading Language and rendered with WebGPU.',
    ),
  ).toBeVisible();
});

test('Get started links to the getting started guide', async ({ page }) => {
  await open(page);

  const getStarted = page.getByRole('link', { name: 'Get started' });

  await expect(getStarted).toHaveAttribute('href', '/getting-started');
  expect(await statusOf(page, '/getting-started')).toBe(200);
});

test('Get started shows no underline on hover', async ({ page }) => {
  await open(page);

  const getStarted = page.getByRole('link', { name: 'Get started' });

  await getStarted.hover();
  await expect(getStarted).toHaveCSS('text-decoration-line', 'none');
});

test('the hero shows the Aurora poster first, then the live scene', async ({ page, request }) => {
  const html = await (await request.get('/')).text();

  expect(html).toMatch(/<img[^>]+src="[^"]*aurora-hero\.jpg[^"]*"/);

  await open(page);

  await expect(page.locator('[data-home-hero] canvas')).toBeAttached();
});

test('seven favorites link to their pages, in order', async ({ page }) => {
  await open(page);

  const hrefs = await favorites(page).evaluateAll((links) =>
    links.map((link) => link.getAttribute('href') ?? ''),
  );

  expect(hrefs).toEqual(FAVORITES.map((slug) => `/components/${slug}`));

  for (const href of hrefs) {
    expect(await statusOf(page, href), href).toBe(200);
  }
});

test('a favorite is named for its component', async ({ page }) => {
  await open(page);

  await expect(favorites(page).first()).toHaveAccessibleName('Simplex Noise');
});

test('each favorite shows its poster', async ({ page }) => {
  await open(page);
  await expect(favorites(page)).toHaveCount(FAVORITES.length);
  await favorites(page).last().scrollIntoViewIfNeeded();

  const readImages = () =>
    favorites(page).evaluateAll((links) =>
      links.map((link) => {
        const image = link.querySelector('img');

        return {
          href: link.getAttribute('href') ?? '',
          src: decodeURIComponent(image?.currentSrc ?? ''),
          loaded: !!image && image.complete && image.naturalWidth > 0,
          shape: image ? image.naturalWidth / image.naturalHeight : 0,
        };
      }),
    );

  await expect
    .poll(async () => (await readImages()).filter((image) => !image.loaded).map((i) => i.href))
    .toEqual([]);

  for (const [index, image] of (await readImages()).entries()) {
    expect(image.src, image.href).toMatch(
      new RegExp(`/posters/${FAVORITES[index]}-card\\.(jpg|png)`),
    );
    expect(image.shape, image.href).toBeCloseTo(320 / 233, 2);
  }
});

test('with no WebGPU, a hovered or focused favorite stays a poster and the hero plays on', async ({
  page,
}) => {
  await open(page);

  const hasAdapter = await page.evaluate(async () => {
    const { gpu } = navigator as { gpu?: { requestAdapter: () => Promise<unknown> } };

    return (await gpu?.requestAdapter()) != null;
  });

  expect(hasAdapter).toBe(false);

  const favorite = favorites(page).first();

  await favorite.hover();
  await favorite.focus();
  await page.waitForTimeout(1_000);

  await expect(favoritesList(page).locator('canvas')).toHaveCount(0);
  await expect(favorite.getByRole('img')).toBeVisible();
  await expect(page.locator('[data-home-hero]')).not.toHaveAttribute('data-paused');
});

test('the features section sits between the favorites and the footer', async ({ page }) => {
  await open(page);

  const heading = page.getByRole('heading', { level: 2, name: FEATURES_HEADING });

  await expect(heading).toBeVisible();

  const favoritesHandle = await favoritesList(page).elementHandle();
  const footerHandle = await page.locator('footer').elementHandle();
  const order = await heading.evaluate(
    (element, [favoritesElement, footer]) => ({
      afterFavorites: !!(
        favoritesElement!.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING
      ),
      beforeFooter: !!(element.compareDocumentPosition(footer!) & Node.DOCUMENT_POSITION_FOLLOWING),
    }),
    [favoritesHandle, footerHandle] as const,
  );

  expect(order).toEqual({ afterFavorites: true, beforeFooter: true });
});

test('four feature cards show their titles and descriptions, in order', async ({ page }) => {
  await open(page);
  await expect(featureCards(page)).toHaveCount(FEATURE_CARDS.length);

  for (const [index, card] of FEATURE_CARDS.entries()) {
    const item = featureCards(page).nth(index);

    await expect(item.getByRole('heading', { level: 3 })).toHaveText(card.title);
    await expect(item.getByText(card.description, { exact: true })).toBeVisible();
  }
});

test('each feature card shows its illustration, hidden from screen readers', async ({ page }) => {
  await open(page);
  await featureCards(page).last().scrollIntoViewIfNeeded();

  for (const [index, card] of FEATURE_CARDS.entries()) {
    const item = featureCards(page).nth(index);

    await expect(item.getByRole('img')).toHaveCount(0);

    if ('text' in card.illustration) {
      const text = item.getByText(card.illustration.text, { exact: true });

      await expect(text).toBeVisible();
      expect(await text.evaluate((element) => !!element.closest('[aria-hidden="true"]'))).toBe(
        true,
      );
      continue;
    }

    const image = item.locator(`img[src="${card.illustration.src}"]`);

    await expect(image).toBeVisible();
    expect(await image.evaluate((element) => !!element.closest('[aria-hidden="true"]'))).toBe(true);
    await expect
      .poll(() =>
        image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0),
      )
      .toBe(true);
  }
});

test('no feature card is a link or takes focus', async ({ page }) => {
  await open(page);
  await expect(featureCards(page)).toHaveCount(FEATURE_CARDS.length);

  await expect(featuresList(page).getByRole('link')).toHaveCount(0);
  await expect(
    featuresList(page).locator('a, button, input, select, textarea, [tabindex]'),
  ).toHaveCount(0);
});

test('the footer shows the wordmark and no links', async ({ page }) => {
  await open(page);

  const footer = page.locator('footer');

  await expect(footer).toHaveCount(1);
  await expect(footer.getByText('shaders', { exact: true })).toBeVisible();
  await expect(footer.getByRole('link')).toHaveCount(0);
});

for (const route of ['/docs', '/getting-started', '/components', '/components/aurora']) {
  test(`${route} renders no footer`, async ({ page }) => {
    await page.goto(route);

    await expect(page.locator('footer')).toHaveCount(0);
  });
}

test('the old placeholder content is gone', async ({ page }) => {
  await open(page);

  await expect(page.getByText(/^Status:/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: '<LinearGradient>' })).toHaveCount(0);
});
