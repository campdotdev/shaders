import { float, screenSize, uniform, vec2 } from 'three/tsl';

import { RIDGE_MAX, ridges } from '../ridges/ridges.js';
import { waves } from '../wave-curve/wave-curve.js';
import type { RidgeColor, RidgeSize, WaveColor, WaveWidth } from './inputs.js';
import { normalizedPattern, type PatternValue, type Position, type Sampler } from './pattern.js';

export function fieldPoint(position: Position, scale: PatternValue) {
  return position.sub(0.5).mul(screenSize.div(screenSize.y)).mul(scale).add(vec2(6.5, 5.5));
}

export function ridgeMask(sample: Sampler) {
  return normalizedPattern((position) => float(sample(position)).div(RIDGE_MAX).clamp(0, 1));
}

export function bandRadius(pixels: PatternValue) {
  const ratio = uniform(1).onRenderUpdate(({ renderer }) => renderer?.getPixelRatio() ?? 1);

  return float(pixels).max(0.001).mul(0.5).mul(ratio).div(screenSize.y);
}

type PatternInput = RidgeColor | RidgeSize | WaveColor | WaveWidth;

function mask(input: PatternInput, phase: PatternValue) {
  if ('ridges' in input) {
    const { scale, waviness } = input.ridges.options;
    const sample = ridges(float(phase), float(waviness));

    return ridgeMask((position) => sample(fieldPoint(position, scale)));
  }

  const tide = waves({
    time: phase,
    frequency: input.wave.frequency,
    amplitude: input.wave.amplitude,
  });

  return 'pixels' in input ? tide.band(bandRadius(input.pixels)) : tide.below();
}

export function samplePattern(
  input: PatternInput,
  { position, phase }: { position: Position; phase: PatternValue },
) {
  const pattern = mask(input, phase);

  return 'colors' in input
    ? pattern.palette(input.colors)(position)
    : pattern.remap(input.min, input.max)(position);
}
