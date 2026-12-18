import { mod, sign, step } from 'three/tsl';

import type { ArcHueFn, HueInterpolation } from './types.js';

const EQUAL_HUE_EPSILON = 1e-6;

const shortestArcHue: ArcHueFn = (h1, h2, t, period) => {
  const half = period / 2;
  const delta = mod(h2.sub(h1).add(half), period).sub(half);

  return h1.add(delta.mul(t));
};

const longestArcHue: ArcHueFn = (h1, h2, t, period) => {
  const half = period / 2;
  const short = mod(h2.sub(h1).add(half), period).sub(half);
  const delta = short.sub(sign(short).mul(period));

  return h1.add(delta.mul(t));
};

const increasingArcHue: ArcHueFn = (h1, h2, t, period) => {
  const delta = mod(h2.sub(h1), period);

  return h1.add(delta.mul(t));
};

const decreasingArcHue: ArcHueFn = (h1, h2, t, period) => {
  const up = mod(h2.sub(h1), period);
  const delta = up.sub(step(EQUAL_HUE_EPSILON, up).mul(period));

  return h1.add(delta.mul(t));
};

export const hueArcInterpolators: Record<HueInterpolation, ArcHueFn> = {
  shorter: shortestArcHue,
  longer: longestArcHue,
  increasing: increasingArcHue,
  decreasing: decreasingArcHue,
};
