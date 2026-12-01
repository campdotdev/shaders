import { float, uniform } from 'three/tsl';
import { describe, expect, it } from 'vitest';

import { travelingPulse } from './traveling-pulse.js';

describe('travelingPulse', () => {
  it('returns a chainable node', () => {
    const light = travelingPulse(float(0.1), float(0.2), { tail: 0.25, life: 0.5 });

    expect(typeof light.mul).toBe('function');
  });

  it('accepts numeric and node arguments', () => {
    expect(travelingPulse(0.1, 0.2, { tail: 0.25, life: 0.5 })).toBeDefined();
    expect(
      travelingPulse(uniform(0.1), uniform(0.2), { tail: uniform(0.25), life: uniform(0.5) }),
    ).toBeDefined();
  });
});
