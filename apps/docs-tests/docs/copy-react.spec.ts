import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1728, height: 1000 } });

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('Copy React copies the demo with its current params', async ({ page }) => {
  await page.goto('/components/vignette');
  await page.waitForLoadState('networkidle');

  const button = page.getByRole('button', { name: 'Copy React' });

  await expect(button).toBeEnabled();

  const intensity = page.getByRole('slider', { name: 'Intensity' });

  await intensity.focus();
  await page.keyboard.press('End');

  await button.click();

  await expect(button).toHaveAttribute('data-copied', 'true');
  await expect(page.getByText('Copied', { exact: true })).toBeAttached();

  const copied = await page.evaluate(() => navigator.clipboard.readText());

  expect(copied).toContain(
    "import { LinearGradient, ShaderScene, Vignette } from '@camp-dev/shaders'",
  );
  expect(copied).toContain('<LinearGradient />');
  expect(copied).toContain('intensity={1}');

  await expect(button).not.toHaveAttribute('data-copied', 'true', { timeout: 3000 });
});

test('a two-word page copies its PascalCase tag, not its label', async ({ page }) => {
  await page.goto('/components/conic-gradient');
  await page.waitForLoadState('networkidle');

  const button = page.getByRole('button', { name: 'Copy React' });

  await expect(button).toBeEnabled();
  await button.click();
  await expect(button).toHaveAttribute('data-copied', 'true');

  const copied = await page.evaluate(() => navigator.clipboard.readText());

  expect(copied).toContain("import { ConicGradient, ShaderScene } from '@camp-dev/shaders'");
  expect(copied).toContain('<ConicGradient');
  expect(copied).not.toContain('Conic Gradient');
});

test('the menu lines up with the button box', async ({ page }) => {
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  const chevron = page.getByRole('button', { name: 'More copy options' });

  await chevron.click();

  const menu = page.getByRole('menu');

  await expect(menu).toBeVisible();

  const [boxRight, menuRight, shaderRight] = await Promise.all([
    chevron.evaluate((element) => element.parentElement!.getBoundingClientRect().right),
    menu.evaluate((element) => element.getBoundingClientRect().right),
    page.locator('[data-shader-demo]').evaluate((element) => element.getBoundingClientRect().right),
  ]);

  expect(menuRight).toBe(boxRight);
  expect(shaderRight).toBe(boxRight);

  const rows = page.getByRole('menuitem');

  await expect(rows).toHaveText(['Copy as markdown', 'View as markdown']);
});
