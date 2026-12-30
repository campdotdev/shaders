import { uniform, vec2 } from 'three/tsl';
import { describe, expect, it } from 'vitest';

import { normalizedPattern } from '../pattern/pattern.js';
import { ridges } from './ridges.js';

describe('ridges', () => {
  it('can use the same palette and remap operations as a wave', () => {
    const sample = ridges(uniform(0), uniform(1));
    const pattern = normalizedPattern((position) => sample(position).clamp(0, 1));
    const color = pattern.palette(['#070f14', '#00846e', '#9dffe5']);
    const size = pattern.remap(1, 8);
    const position = vec2(6.5, 5.5);

    expect(color(position).rgb.isNode).toBe(true);
    expect(size(position).isNode).toBe(true);
  });

  it('samples multiple positions with the same phase and waviness', () => {
    const sample = ridges(uniform(0), uniform(1));
    const first = sample(vec2(5, 6));
    const second = sample(vec2(6, 5));

    expect(first.sub(second).isNode).toBe(true);
  });
});
