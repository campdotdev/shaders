import { uniform, vec2, vec3 } from 'three/tsl';
import { describe, expect, it, vi } from 'vitest';

import { edgeGlow } from '../edge-glow/edge-glow.js';
import { waves } from '../wave-curve/wave-curve.js';
import { drawLines } from './lines.js';

const layers = [
  { width: uniform(0.08), color: vec3(0, 1, 1) },
  { width: 0.04, color: vec3(1, 0, 1) },
];

describe('drawLines', () => {
  it('keeps path indices attached to their own styles when the front changes', () => {
    const tide = waves({ frequency: 1, amplitude: 0.2, time: uniform(0) });
    const order: number[] = [];

    for (const front of ['first', 'last'] as const) {
      const pixel = drawLines(vec2(0.5, 0.5), {
        path: (x, index) => {
          order.push(index);

          return tide.heightAt(x, index * 0.35);
        },
        layers,
        front,
        opacity: 0.85,
      });

      expect(pixel.a.isNode).toBe(true);
    }

    expect(order).toEqual([1, 0, 0, 1]);
  });

  it('accepts a straight path without a wave or a clock', () => {
    const pixel = drawLines(vec2(0.2, 0.6), {
      path: (x, index) => x.mul(0.5).add(index * 0.1),
      layers,
    });

    expect(pixel.rgb.isNode).toBe(true);
  });

  it('passes each band boundary to the same edge treatment before compositing', () => {
    const edge = vi.fn(edgeGlow({ width: uniform(2), softness: 0.75, intensity: 1 }));
    const pixel = drawLines(vec2(0.4, 0.5), { path: (x) => x, layers, edge });

    expect(edge).toHaveBeenCalledTimes(layers.length);
    expect(edge.mock.calls[0]?.[0]).not.toBe(edge.mock.calls[1]?.[0]);
    expect(pixel.a.isNode).toBe(true);
  });
});
