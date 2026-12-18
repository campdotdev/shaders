import { expect, test } from '@playwright/test';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('the rows point at the page export and copy it', async ({ page }) => {
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  await page.getByRole('button', { name: 'More copy options' }).click();

  const view = page.getByRole('menuitem', { name: 'View as markdown' });

  await expect(view).toHaveAttribute('href', '/md/components/aurora.md');
  await expect(view).toHaveAttribute('target', '_blank');

  const copy = page.getByRole('menuitem', { name: 'Copy as markdown' });

  await expect(copy).not.toHaveAttribute('aria-disabled', 'true');
  await copy.click();

  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toMatch(/^# Aurora\n/);
  const copied = await page.evaluate(() => navigator.clipboard.readText());

  expect(copied).toContain("import { Aurora, ShaderScene } from '@camp-dev/shaders'");
  expect(copied).toContain('| Prop | Type | Default | Description |');
});

test('a markdown copy lights the chevron, not the Copy React button', async ({ page }) => {
  await page.goto('/components/aurora');
  await page.waitForLoadState('networkidle');

  const trigger = page.getByRole('button', { name: 'More copy options' });

  await trigger.click();

  const copy = page.getByRole('menuitem', { name: 'Copy as markdown' });

  await expect(copy).not.toHaveAttribute('aria-disabled', 'true');
  await copy.click();

  await expect(trigger).toHaveAttribute('data-copied', 'true');
  await expect(page.getByRole('button', { name: 'Copy React' })).not.toHaveAttribute(
    'data-copied',
    'true',
  );
});

test('the export is served for a component page and a prose page', async ({ request }) => {
  const component = await request.get('/md/components/aurora.md');

  expect(component.ok()).toBe(true);
  expect(await component.text()).toContain('[Live demo](/components/aurora)');

  const prose = await request.get('/md/getting-started.md');

  expect(prose.ok()).toBe(true);
  expect((await prose.text()).startsWith('# Get Started\n')).toBe(true);
});
