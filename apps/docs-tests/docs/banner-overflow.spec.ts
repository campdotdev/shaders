import { expect, test } from '@playwright/test';

const routes = ['/components', '/components/led-wall'];

const widths = [1280, 1024];

for (const route of routes) {
  for (const width of widths) {
    test(`${route} has no horizontal scroll at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 720 });
      await page.goto(route);
      await page.waitForLoadState('networkidle');

      const [scrollWidth, clientWidth] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);

      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    });
  }
}
