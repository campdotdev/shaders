import { dFdx, dFdy, float, length, mix, smoothstep, uniform, vec2 } from 'three/tsl';

import type { PatternValue, Position } from '../pattern/pattern.js';

interface EdgeGlowOptions {
  width: PatternValue;
  softness: PatternValue;
  intensity: PatternValue;
}

export function edgeGlow({ width, softness, intensity }: EdgeGlowOptions) {
  const pixelRatio = uniform(1).onRenderUpdate(({ renderer }) => renderer?.getPixelRatio() ?? 1);
  const radius = float(width).max(0).mul(pixelRatio);
  const diffusion = float(softness).clamp(0, 1);
  const strength = float(intensity).max(0).mul(radius.min(1));

  return (boundary: Position, unitsPerPixel?: Position) => {
    const pixel = unitsPerPixel ?? length(vec2(dFdx(boundary), dFdy(boundary)));
    const distance = boundary.abs().div(pixel.max(1e-6).mul(radius.max(1)));
    const core = smoothstep(0, 1, distance).oneMinus();
    const halo = smoothstep(0, diffusion.mul(9).add(1), distance).oneMinus().pow(3);

    return mix(core, halo, diffusion.mul(0.6)).mul(strength);
  };
}
