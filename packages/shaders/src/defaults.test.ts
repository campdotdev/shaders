// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { STYLE_DIAL_DEFAULTS } from './defaults.js';

describe('@camp-dev/shaders/defaults', () => {
  it('runs with no DOM globals present', () => {
    expect(typeof self).toBe('undefined');
  });

  it("exposes FractalNoise's style dial defaults", () => {
    expect(STYLE_DIAL_DEFAULTS.veins).toEqual({ contrast: 1, balance: 0.8 });
  });
});
