// Guards the private three field that resetRendererClock and
// holdRendererClock write to (SHA-370). Neither reports a missing field, and
// unit tests can't notice one, because three creates it only once a real
// backend is up. This opens a dev probe that looks for the field on a live
// renderer, and keeps no baseline.
import { expect, test } from './fixtures';

const CLOCK_MOVED = [
  "three's clock is no longer a number at renderer._nodes.nodeFrame.time, so",
  "resetRendererClock and holdRendererClock can't set it. A first frame no longer matches its",
  'poster, and a paused scene jumps ahead when it resumes. Find where this three version keeps',
  'the clock, then update packages/shaders/src/runtime/clock/reset-clock.ts and the path in',
  'apps/docs/src/app/dev/renderer-clock-probe/probe-scene.tsx.',
].join(' ');

test("renderer clock: three keeps it where the library's clock code looks", async ({ page }) => {
  await page.goto('/dev/renderer-clock-probe');
  const probe = page.locator('[data-renderer-clock-probe]');

  // The probe sets the attribute once the renderer is up. Waiting for either
  // answer keeps a scene that never started from reading as a moved clock.
  // The 60 s matches waitForShader's budget for CI's software rendering.
  await expect(probe, 'The probe scene never started, so it never looked').toHaveAttribute(
    'data-node-clock',
    /^(present|missing)$/,
    { timeout: 60_000 },
  );
  expect(await probe.getAttribute('data-node-clock'), CLOCK_MOVED).toBe('present');
});
