// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { useDisplayGamut } from './gamut.js';

describe('@camp-dev/shaders/gamut', () => {
  it('imports with no DOM globals present', () => {
    expect(typeof self).toBe('undefined');
  });

  it('exposes the hook through the subpath entry', () => {
    expect(typeof useDisplayGamut).toBe('function');
  });
});
