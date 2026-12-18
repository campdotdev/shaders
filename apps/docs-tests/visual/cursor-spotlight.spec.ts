import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { waitForShader } from './helpers';

const PAGE_URL = '/components/cursor-spotlight?visualTest=1&pointer=1';

const POINTER_AT = [0.3, 0.4] as const;

async function openLit(page: Page) {
  await page.goto(PAGE_URL);
  const canvas = page.locator('canvas').first();

  await canvas.waitFor();
  await page.waitForFunction(
    () =>
      (window as unknown as { __shadersTestAwaitingPointer?: boolean })
        .__shadersTestAwaitingPointer === true,
    undefined,
    { timeout: 60_000 },
  );

  const box = await canvas.boundingBox();

  if (box === null) throw new Error('canvas has no bounding box');
  await page.mouse.move(box.x + box.width * POINTER_AT[0], box.y + box.height * POINTER_AT[1]);
  await waitForShader(page);

  return canvas;
}

test('CursorSpotlight — lit under a still pointer', async ({ page }) => {
  const canvas = await openLit(page);

  await expect(canvas).toHaveScreenshot('cursor-spotlight-lit.png');
});

test('CursorSpotlight — brightens under the pointer', async ({ page }) => {
  const canvas = await openLit(page);
  const shot = await canvas.screenshot();
  const levels = await page.evaluate(
    async ({ pngBase64, pointer }) => {
      const response = await fetch(`data:image/png;base64,${pngBase64}`);
      const bitmap = await createImageBitmap(await response.blob());
      const scratch = document.createElement('canvas');

      scratch.width = bitmap.width;
      scratch.height = bitmap.height;
      const context = scratch.getContext('2d')!;

      context.drawImage(bitmap, 0, 0);
      const luminanceAt = (fractionX: number, fractionY: number) => {
        const x = Math.floor(bitmap.width * fractionX);
        const y = Math.floor(bitmap.height * fractionY);
        const [red = 0, green = 0, blue = 0] = context.getImageData(x, y, 1, 1).data;

        return (red + green + blue) / 3;
      };

      return {
        lit: luminanceAt(pointer[0], pointer[1]),
        mirror: luminanceAt(1 - pointer[0], 1 - pointer[1]),
      };
    },
    { pngBase64: shot.toString('base64'), pointer: POINTER_AT },
  );

  const detail = JSON.stringify(levels);

  expect(levels.lit, `spotlight missing: ${detail}`).toBeGreaterThan(levels.mirror + 15);
});
