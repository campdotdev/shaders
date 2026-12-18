import { describe, expect, it } from 'vitest';

import { onCanvasHalfStretch } from './intro.js';

const WIDE = 16 / 9;

describe('onCanvasHalfStretch', () => {
  it('is half the canvas width for a level ribbon', () => {
    expect(onCanvasHalfStretch({ aspect: 2, angle: 0, reach: 0 })).toBeCloseTo(1);
  });

  it('is half the canvas height for an upright ribbon', () => {
    expect(onCanvasHalfStretch({ aspect: 2, angle: 90, reach: 0 })).toBeCloseTo(0.5);
  });

  it('follows the center line to the edge it leaves through', () => {
    expect(onCanvasHalfStretch({ aspect: WIDE, angle: 12, reach: 0 })).toBeCloseTo(0.9087, 3);
    expect(onCanvasHalfStretch({ aspect: 1, angle: 12, reach: 0 })).toBeCloseTo(0.5112, 3);
  });

  it('grows with the reach, since a strand beside the center line stays on the canvas longer', () => {
    const narrow = onCanvasHalfStretch({ aspect: WIDE, angle: 12, reach: 0 });
    const wide = onCanvasHalfStretch({ aspect: WIDE, angle: 12, reach: 0.2 });

    expect(wide - narrow).toBeCloseTo(0.2 * Math.tan((12 * Math.PI) / 180), 4);
  });

  it("stops growing at the canvas's far corner", () => {
    const radians = (12 * Math.PI) / 180;
    const corner = (WIDE / 2) * Math.cos(radians) + 0.5 * Math.sin(radians);

    expect(onCanvasHalfStretch({ aspect: WIDE, angle: 12, reach: 5 })).toBeCloseTo(corner, 5);
  });

  it('leaves a level ribbon alone, whatever the reach', () => {
    expect(onCanvasHalfStretch({ aspect: 2, angle: 0, reach: 0.4 })).toBeCloseTo(1);
    expect(onCanvasHalfStretch({ aspect: 2, angle: 0, reach: 0.5 })).toBeCloseTo(1);
    expect(onCanvasHalfStretch({ aspect: 2, angle: 0, reach: 0.9 })).toBeCloseTo(1);
  });

  it('leaves an upright ribbon alone, whatever the reach', () => {
    expect(onCanvasHalfStretch({ aspect: 2, angle: 90, reach: 1 })).toBeCloseTo(0.5);
    expect(onCanvasHalfStretch({ aspect: 2, angle: 90, reach: 2 })).toBeCloseTo(0.5);
  });

  it('is the same for an angle turned the other way or by half a turn', () => {
    const base = onCanvasHalfStretch({ aspect: WIDE, angle: 30, reach: 0.2 });

    expect(onCanvasHalfStretch({ aspect: WIDE, angle: -30, reach: 0.2 })).toBeCloseTo(base);
    expect(onCanvasHalfStretch({ aspect: WIDE, angle: 210, reach: 0.2 })).toBeCloseTo(base);
  });
});
