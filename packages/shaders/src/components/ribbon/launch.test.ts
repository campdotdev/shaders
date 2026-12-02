import { describe, expect, it } from 'vitest';

import { createHoverLauncher, type LaunchGuards, strokePoint } from './launch.js';

// A canvas 400 CSS pixels tall, pulses 40 pixels apart and half a second
// apart at least, and a ribbon that reaches 0.3 units from its axis.
const guards: LaunchGuards = { spacing: 40, floor: 0.5, farthest: 0.3, canvasHeight: 400 };

describe('createHoverLauncher', () => {
  it('launches at the first point on the ribbon', () => {
    const launcher = createHoverLauncher();

    expect(launcher.shouldLaunch([0, 0.1], 0, guards)).toBe(true);
  });

  it('skips a point too far from the axis to touch the ribbon', () => {
    const launcher = createHoverLauncher();

    expect(launcher.shouldLaunch([0, 0.31], 0, guards)).toBe(false);
    expect(launcher.shouldLaunch([0, -0.31], 0, guards)).toBe(false);
  });

  it('waits for the cursor to travel the spacing from the last launch', () => {
    const launcher = createHoverLauncher();

    launcher.shouldLaunch([0, 0], 0, guards);

    // 0.09 units of a 400 pixel canvas is 36 pixels: under the spacing.
    expect(launcher.shouldLaunch([0.09, 0], 10, guards)).toBe(false);
    // 0.11 units is 44 pixels.
    expect(launcher.shouldLaunch([0.11, 0], 10, guards)).toBe(true);
  });

  it('waits out the time floor, however far the cursor went', () => {
    const launcher = createHoverLauncher();

    launcher.shouldLaunch([0, 0], 0, guards);

    expect(launcher.shouldLaunch([0.5, 0], 0.4, guards)).toBe(false);
    expect(launcher.shouldLaunch([0.5, 0], 0.5, guards)).toBe(true);
  });

  it('measures the spacing from the last launch, not from a skipped point', () => {
    const launcher = createHoverLauncher();

    launcher.shouldLaunch([0, 0], 0, guards);
    launcher.shouldLaunch([0.5, 0], 0.1, guards);

    // Back near the first launch. The skipped point at 0.5 left no mark.
    expect(launcher.shouldLaunch([0.05, 0], 10, guards)).toBe(false);
  });
});

describe('strokePoint', () => {
  it('puts the canvas center at the origin, with y up, in canvas heights', () => {
    expect(strokePoint([0.5, 0.5], 2, 0)).toEqual([0, 0]);

    // The top-right corner of a canvas twice as wide as it is tall.
    const [x, y] = strokePoint([1, 0], 2, 0);

    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(0.5);
  });

  it('turns the point back by the angle the ribbon is turned', () => {
    // A ribbon turned 90 degrees counter-clockwise runs up the canvas, so
    // the top of the canvas is half a unit along the ribbon.
    const [x, y] = strokePoint([0.5, 0], 2, 90);

    expect(x).toBeCloseTo(0.5);
    expect(y).toBeCloseTo(0);
  });
});
