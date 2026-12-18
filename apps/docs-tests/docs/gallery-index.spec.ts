import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 2000 } });

interface Card {
  href: string;
  title: string;
  description: string;
  posterLoaded: boolean;
}

async function open(page: Page): Promise<void> {
  await page.goto('/gallery');
  await page.waitForLoadState('networkidle');
}

async function readCards(page: Page): Promise<Card[]> {
  return page.locator('article a[aria-describedby]').evaluateAll((links) =>
    links.map((link) => {
      const referenced = (name: string) => document.getElementById(link.getAttribute(name) ?? '');
      const title = referenced('aria-labelledby');
      const description = referenced('aria-describedby');
      const poster = link.querySelector('img');

      if (!title || !description || !poster) {
        throw new Error(`a card is missing a part: ${link.outerHTML}`);
      }

      return {
        href: link.getAttribute('href') ?? '',
        title: title.innerText,
        description: description.innerText,
        posterLoaded: poster.complete && poster.naturalWidth > 0,
      };
    }),
  );
}

test('each card links to its composition, titled and described from the registry', async ({
  page,
}) => {
  await open(page);

  const cards = await readCards(page);

  expect(cards.length).toBeGreaterThan(0);

  const pages = await page.evaluate(
    (hrefs) =>
      Promise.all(
        hrefs.map(async (href) => {
          const response = await fetch(href);
          const html = new DOMParser().parseFromString(await response.text(), 'text/html');

          return {
            href,
            status: response.status,
            title: html.querySelector('h1')?.textContent ?? '',
            description:
              html.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
          };
        }),
      ),
    cards.map((card) => card.href),
  );

  expect(pages).toEqual(
    cards.map(({ href, title, description }) => ({ href, status: 200, title, description })),
  );
});

test('each card shows its poster', async ({ page }) => {
  await open(page);

  await expect
    .poll(async () =>
      (await readCards(page)).filter((card) => !card.posterLoaded).map((card) => card.href),
    )
    .toEqual([]);
});

test('the Gallery fills the content column with at least three tracks on a wide desktop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);

  const article = page.getByRole('article');
  const grid = article.getByRole('list');
  const articleWidth = await article.evaluate((element) => element.clientWidth);
  const { width, columns } = await grid.evaluate((element) => ({
    width: element.clientWidth,
    columns: getComputedStyle(element).gridTemplateColumns.split(' ').length,
  }));

  expect(width).toBe(articleWidth);
  expect(columns).toBeGreaterThanOrEqual(3);
});
