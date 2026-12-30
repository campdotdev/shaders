import { float, fract, fwidth, mix, smoothstep } from 'three/tsl';

import {
  bandWeight,
  normalizedPattern,
  type PatternValue,
  type Sampler,
} from '../../../../../../packages/shaders/src/primitives/pattern/pattern';

export interface Tuning<T = number, Width = T> {
  level: T;
  width: Width;
  frequency: T;
  strength: T;
}

export const initialTuning: Tuning = { level: 0.25, width: 0.009, frequency: 16, strength: 0.28 };

export function mineralVeins(
  sample: Sampler,
  { level, width, frequency, strength }: Tuning<PatternValue, PatternValue | Sampler>,
) {
  return normalizedPattern((position) => {
    const field = float(sample(position)).toVar();
    const offset = field.sub(level);
    const footprint = fwidth(field);
    const localWidth = float(typeof width === 'function' ? width(position) : width);
    const radius = footprint.mul(0.5).max(localWidth).max(1e-6);
    const vein = bandWeight(offset, radius).mul(localWidth.div(radius));

    const layer = fract(offset.mul(frequency).add(0.5)).sub(0.5);
    const blur = smoothstep(0.2, 0.75, footprint.mul(frequency));
    const strands = mix(bandWeight(layer, 0.18), float(0.18), blur);
    const base = bandWeight(field, 0.5).pow(2).mul(0.16);
    const deposit = bandWeight(offset, 0.16).mul(strands.mul(strength).add(0.06));

    return mix(base.add(deposit), float(1), vein);
  });
}
