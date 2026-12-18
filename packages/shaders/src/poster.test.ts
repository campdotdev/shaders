// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { ShaderPoster } from './poster.js';

describe('@camp-dev/shaders/poster', () => {
  it('imports with no DOM globals present', () => {
    expect(typeof self).toBe('undefined');
  });

  it('exposes the poster component through the subpath entry', () => {
    expect(typeof ShaderPoster).toBe('function');
  });
});
