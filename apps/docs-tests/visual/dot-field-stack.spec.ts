import { expect, test } from './fixtures';
import { readCanvasPixels, waitForShader } from './helpers';

test('DotField — stacked over a gradient shows the layer beneath between dots', async ({
  page,
}) => {
  await page.goto('/dev/dot-field-stack-probe?visualTest=1');
  await page.locator('canvas').first().waitFor();
  await waitForShader(page);

  const { width, height, rgb } = await readCanvasPixels(page);
  let gradientPixels = 0;
  let dotPixels = 0;
  const totalPixels = width * height;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue] = rgb(x, y);

      if (red > 230 && green > 230 && blue > 230) {
        dotPixels += 1;
      } else if (red > 140 && red > blue + 50) {
        gradientPixels += 1;
      }
    }
  }
  const fractions = { gradient: gradientPixels / totalPixels, dots: dotPixels / totalPixels };

  expect(fractions.gradient, `fractions: ${JSON.stringify(fractions)}`).toBeGreaterThan(0.8);

  expect(fractions.dots, `fractions: ${JSON.stringify(fractions)}`).toBeGreaterThan(0.0005);
  expect(fractions.dots, `fractions: ${JSON.stringify(fractions)}`).toBeLessThan(0.3);
});
