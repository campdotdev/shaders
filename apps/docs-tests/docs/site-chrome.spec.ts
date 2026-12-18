import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const sidebar = (page: Page) => page.locator('nav[aria-label="Docs"]');
const breadcrumbs = (page: Page) => page.getByRole('navigation', { name: 'Breadcrumb' });

async function hrefsIn(page: Page, selector: string): Promise<string[]> {
  return page
    .locator(selector)
    .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''));
}

test('the header Docs link opens the docs home', async ({ page }) => {
  await page.goto('/getting-started');
  await page.waitForLoadState('networkidle');

  await page.locator('header nav[aria-label="Site"]').getByRole('link', { name: 'Docs' }).click();

  await expect(page).toHaveURL('/docs');
  await expect(page.getByRole('heading', { level: 1, name: 'Documentation' })).toBeVisible();
});

test('the docs home sits in the docs layout, first in the sidebar', async ({ page }) => {
  await page.goto('/docs');
  await page.waitForLoadState('networkidle');

  await expect(sidebar(page)).toBeVisible();

  const firstRow = sidebar(page).getByRole('link').first();

  await expect(firstRow).toHaveAttribute('href', '/docs');
  await expect(firstRow).toHaveAttribute('aria-current', 'page');
});

test('the docs home links to every sidebar row and to the components index', async ({ page }) => {
  await page.goto('/docs');
  await page.waitForLoadState('networkidle');

  const rows = (await hrefsIn(page, 'nav[aria-label="Docs"] a')).filter((href) => href !== '/docs');
  const pageLinks = await hrefsIn(page, 'article a');

  expect(rows.length).toBeGreaterThan(0);

  for (const href of rows) {
    expect(pageLinks, `the docs home is missing ${href}`).toContain(href);
  }

  await expect(
    page.locator('article').getByRole('link', { name: 'React components' }),
  ).toHaveAttribute('href', '/components');
});

for (const route of ['/components/aurora', '/getting-started', '/react/api']) {
  test(`the Documentation breadcrumb on ${route} links to the docs home`, async ({ page }) => {
    await page.goto(route);
    await page.waitForLoadState('networkidle');

    await expect(breadcrumbs(page).getByRole('link', { name: 'Documentation' })).toHaveAttribute(
      'href',
      '/docs',
    );
  });
}

test('the components index reads Home, Documentation, Components', async ({ page }) => {
  await page.goto('/components');
  await page.waitForLoadState('networkidle');

  const trail = breadcrumbs(page);

  await expect(trail.getByRole('listitem')).toHaveText(['Home', 'Documentation', 'Components']);
  await expect(trail.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
  await expect(trail.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', '/docs');
  await expect(trail.getByText('Components')).toHaveAttribute('aria-current', 'page');
});

for (const route of ['/', '/docs', '/getting-started', '/components', '/components/aurora']) {
  test(`${route} has no link to /examples`, async ({ page }) => {
    await page.goto(route);
    await page.waitForLoadState('networkidle');

    await expect(page.locator('a[href="/examples"]')).toHaveCount(0);
  });
}

test('the narrow-viewport nav links Docs to the docs home and has no Examples', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/getting-started');
  await page.waitForLoadState('networkidle');

  await page.getByRole('button', { name: 'Open site navigation' }).click();

  const dialog = page.getByRole('dialog', { name: 'Site navigation' });

  await expect(dialog.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/docs');
  await expect(dialog.getByRole('link', { name: 'Examples' })).toHaveCount(0);
});

test('the static export has no /examples page', async ({ request }) => {
  const response = await request.get('/examples');

  expect(response.status()).toBe(404);
});

test('site search excludes removed pages and docs-home page listings', async ({ page }) => {
  await page.goto('/getting-started');
  await page.waitForLoadState('networkidle');

  const urls = await page.evaluate(async () => {
    const path = '/pagefind/pagefind.js';
    const pagefind = (await import(path)) as {
      search: (
        query: string,
      ) => Promise<{ results: Array<{ data: () => Promise<{ url: string }> }> }>;
    };

    async function searchUrls(query: string) {
      const search = await pagefind.search(query);
      const results = await Promise.all(search.results.map((result) => result.data()));

      return results.map((result) =>
        new URL(result.url, location.origin).pathname.replace(/(?:\.html|\/)$/, ''),
      );
    }

    const [examples, getStarted] = await Promise.all([
      searchUrls('examples'),
      searchUrls('Get Started'),
    ]);

    return { examples, getStarted };
  });

  expect(urls.examples.filter((url) => url.startsWith('/examples'))).toEqual([]);
  expect(urls.getStarted).toContain('/getting-started');
  expect(urls.getStarted).not.toContain('/docs');
});
