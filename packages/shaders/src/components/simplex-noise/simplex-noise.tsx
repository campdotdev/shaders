'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { ColorStop } from '../shared/color.js';
import { SimplexNoiseShader } from './shader.js';

export type { ColorStop } from '../shared/color.js';

export interface SimplexNoiseProps {
  stops?: ColorStop[];
  scale?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  contrast?: AnimatableProp<number>;
  balance?: AnimatableProp<number>;
  softness?: AnimatableProp<number>;
  seed?: number;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

const DEFAULT_STOPS: ColorStop[] = [
  { color: 'oklch(0.196 0.025 235)' },
  { color: 'oklch(0.346 0.198 265.847)' },
  { color: 'oklch(0.460 0.248 293.328)' },
  { color: 'oklch(0.720 0.250 320)' },
  { color: 'oklch(0.932 0.047 343.895)' },
];

export function SimplexNoise({
  stops = DEFAULT_STOPS,
  scale = 10,
  speed = 0.2,
  contrast = 2.5,
  balance = 0.5,
  softness = 0,
  seed = 0,
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: SimplexNoiseProps) {
  return (
    <SimplexNoiseShader
      balance={balance}
      colorSpace={colorSpace}
      contrast={contrast}
      hueInterpolation={hueInterpolation}
      scale={scale}
      seed={seed}
      softness={softness}
      speed={speed}
      stops={stops}
    />
  );
}
