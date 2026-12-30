import { uniform, vec2 } from 'three/tsl';
import { describe, expect, it } from 'vitest';

import { waveCurve, waves } from './wave-curve.js';

describe('waveCurve', () => {
  it('provides a chainable vertical offset with no phase shift', () => {
    const curve = waveCurve(0.25, 0, { frequency: 4, amplitude: 0.4 });

    expect(curve.offset().abs().isNode).toBe(true);
  });

  it('supports several phase shifts on the same curve with live inputs', () => {
    const curve = waveCurve(uniform(0.25), uniform(1), {
      frequency: uniform(4),
      amplitude: uniform(0.4),
    });

    const front = curve.offset(0);
    const back = curve.offset(uniform(0.35));

    expect(front.sub(back).isNode).toBe(true);
  });
});

describe('waves', () => {
  it('can color the surface and size marks from one animated wave', () => {
    const tide = waves({ frequency: uniform(4), amplitude: 0.4, time: uniform(0) });
    const water = tide.below().palette(['#2c5aff', '#17edff']);
    const size = tide.band().remap(1, 8);
    const position = vec2(0.5, 0.5);

    expect(water(position).rgb.isNode).toBe(true);
    expect(size(position).isNode).toBe(true);
  });

  it('lets one wave size marks at different positions with a reusable band', () => {
    const tide = waves({ frequency: uniform(4), amplitude: 0.4, time: uniform(0) });
    const band = tide.band(uniform(0.25));
    const size = band.remap(1, uniform(8));

    expect(size(vec2(0.5, 0.5)).isNode).toBe(true);
    expect(size(vec2(0.5, 0.8)).isNode).toBe(true);
    expect(band.remap(8, 1)(vec2(0.25, 0.25)).isNode).toBe(true);
  });
});

it('samples staggered line heights and a boundary from the same wave', () => {
  const tide = waves({ frequency: 1, amplitude: 0.2, time: uniform(0) });
  const position = vec2(0.25, 0.5);
  const foreground = tide.heightAt(position.x);
  const background = tide.heightAt(position.x, uniform(0.35));

  expect(foreground.sub(background).isNode).toBe(true);
  expect(tide.verticalOffset(position).isNode).toBe(true);
});
