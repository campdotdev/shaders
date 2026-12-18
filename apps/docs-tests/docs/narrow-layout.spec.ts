import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

const routes = ['/', '/components', '/components/aurora', '/getting-started', '/docs'];

for (const route of routes) {
  test(`${route} has no horizontal scroll at 390px`, async ({ page }) => {
    await page.goto(route);
    await page.waitForLoadState('networkidle');

    const [scrollWidth, clientWidth] = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.clientWidth,
    ]);

    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
}

test('the banner shader stops at the band, clear of the dropdown', async ({ page }) => {
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  const { sceneBottom, bandBottom, dropdownTop } = await page.evaluate(() => {
    const scene = document.querySelector('div[class*="section-banner_scene"]')!;
    const band = document
      .querySelector('div[class*="section-banner_inner"]')!
      .closest('div[class*="section-banner_banner"]')!;
    const dropdown = document.querySelector('div[class*="docs-nav-dropdown_root"]')!;

    return {
      sceneBottom: scene.getBoundingClientRect().bottom,
      bandBottom: band.getBoundingClientRect().bottom,
      dropdownTop: dropdown.getBoundingClientRect().top,
    };
  });

  expect(sceneBottom).toBeCloseTo(bandBottom, 0);
  expect(sceneBottom).toBeLessThanOrEqual(dropdownTop);
});

test('the dropdown replaces the sidebar and closes on navigation', async ({ page }) => {
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  await expect(page.locator('nav[aria-label="Docs"]')).toBeHidden();

  const trigger = page.getByRole('button', { name: 'Aurora' });

  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');

  const row = page.locator('nav[aria-label="Docs menu"] a', { hasText: 'Vignette' });

  await expect(row).toBeVisible();

  const [newTab] = await Promise.all([
    page.context().waitForEvent('page'),
    row.click({ modifiers: ['ControlOrMeta'] }),
  ]);

  await newTab.close();
  await expect(page).toHaveURL('/components/aurora');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');

  await row.click();
  await expect(page).toHaveURL('/components/vignette');
  await expect(page.getByRole('button', { name: 'Vignette' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
});

test('the hamburger opens the site nav, and Escape and a link close it', async ({ page }) => {
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  await expect(page.locator('header nav[aria-label="Site"]')).toBeHidden();

  const open = page.getByRole('button', { name: 'Open site navigation' });
  const dialog = page.getByRole('dialog', { name: 'Site navigation' });

  await open.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close' })).toHaveAttribute('tabindex', '-1');
  await page.locator('header button[aria-label="Close site navigation"]').click();
  await expect(dialog).toBeHidden();

  await open.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await open.click();
  await dialog.getByRole('link', { name: 'Docs' }).click();
  await expect(page).toHaveURL('/docs');
  await expect(dialog).toBeHidden();
});

test('a press beside the links dismisses the site nav', async ({ page }) => {
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  const dialog = page.getByRole('dialog', { name: 'Site navigation' });

  await page.getByRole('button', { name: 'Open site navigation' }).click();
  await expect(dialog).toBeVisible();

  const docsLink = await dialog.getByRole('link', { name: 'Docs' }).boundingBox();

  if (!docsLink) throw new Error('the site nav has no Docs link to aim beside');

  await page.mouse.click(40, docsLink.y + docsLink.height / 2);

  await expect(dialog).toBeHidden();
});

test('widening past the site-nav breakpoint closes the dialog', async ({ page }) => {
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  const dialog = page.getByRole('dialog', { name: 'Site navigation' });

  await page.getByRole('button', { name: 'Open site navigation' }).click();
  await expect(dialog).toBeVisible();

  await page.setViewportSize({ width: 700, height: 844 });

  await expect(dialog).toBeHidden();
  await expect(page.locator('header nav[aria-label="Site"]')).toBeVisible();
});

test('at 700px the sidebar is gone and the header keeps its links', async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 844 });
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  await expect(page.locator('nav[aria-label="Docs"]')).toBeHidden();

  const trigger = page.getByRole('button', { name: 'Aurora' });

  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(page.locator('nav[aria-label="Docs menu"]')).toBeVisible();

  await expect(page.locator('header nav[aria-label="Site"]')).toBeVisible();
});

test('at 1100px the sidebar is back and the demo grid is stacked', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 844 });
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  await expect(page.locator('nav[aria-label="Docs"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aurora' })).toBeHidden();

  const shader = await page.locator('[data-shader-demo]').first().boundingBox();
  const controls = await page.getByRole('group', { name: 'Shader controls' }).boundingBox();

  if (!shader || !controls) throw new Error('the demo grid is missing a shader or a control panel');

  expect(controls.x).toBeCloseTo(shader.x, 0);
  expect(controls.y).toBeGreaterThan(shader.y + shader.height);
});
