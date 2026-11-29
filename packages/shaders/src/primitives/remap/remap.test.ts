import { describe, expect, it } from 'vitest';

import { remap } from './remap.js';

describe('remap', () => {
  it('maps a value across ranges without clamping', () => {
    expect(remap(5, 0, 10, 0, 100)).toBe(50);
    expect(remap(15, 0, 10, 0, 100)).toBe(150);
  });

  it('maps across a reversed input range', () => {
    expect(remap(5, 10, 0, 0, 100)).toBe(50);
  });

  it('maps from an input range that does not start at zero', () => {
    expect(remap(3, 2, 4, 0, 10)).toBe(5);
  });

  it('returns outMin when the input range is empty', () => {
    expect(remap(3, 2, 2, 7, 9)).toBe(7);
  });
});
