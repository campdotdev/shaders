// A real renderer creates its node clock during initialization. Unit tests
// supply that clock themselves, so only a browser can catch a three upgrade
// that moves it. The probe records the clock before the first content frame.
import { expect, test } from './fixtures';

test('three exposes a numeric clock before the first frame', async ({ page }) => {
  await page.goto('/dev/renderer-clock-probe');
  const probe = page.locator('[data-renderer-clock]');

  // An initialization timeout and a missing clock need different diagnoses.
  await probe.waitFor({ state: 'attached', timeout: 60_000 });
  expect(
    await probe.getAttribute('data-renderer-clock'),
    'Expected a finite number at renderer._nodes.nodeFrame.time. Check where three stores the ' +
      'clock and update packages/shaders/src/runtime/clock/reset-clock.ts and the renderer clock probe.',
  ).toBe('present');
});
