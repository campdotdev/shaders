import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const routes = [
  '/',
  '/docs',
  '/components',
  '/components/linear-gradient',
  '/components/radial-gradient',
  '/components/mesh-gradient',
  '/components/aurora',
  '/components/blobs',
  '/components/cursor-smudge',
  '/components/dot-field',
  '/components/fractal-noise',
  '/components/god-rays',
  '/components/grain',
  '/components/simplex-noise',
  '/components/vignette',
  '/components/voronoi',
  '/components/wave-lines',
  // The MDX guides. Their prose links need a cue besides color, which axe's
  // link-in-text-block rule checks.
  '/getting-started',
  '/cli',
  '/changelog',
  '/guides/animation',
  '/guides/color',
  '/guides/perf',
  '/guides/shared-scenes',
  '/react/api',
  '/react/guides/three-r3f',
  '/react/guides/ssr-and-fallbacks',
  '/reference/shaders',
];

for (const route of routes) {
  test(`@a11y axe-clean on ${route}`, async ({ page }) => {
    await page.goto(route);
    await page.waitForLoadState('networkidle');

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .disableRules(['color-contrast'])
      .analyze();

    if (results.violations.length > 0) {
      console.log('axe violations:', JSON.stringify(results.violations, null, 2));
    }
    expect(results.violations).toEqual([]);
  });
}
