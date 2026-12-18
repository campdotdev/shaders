'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { ColorStop } from '../shared/color.js';
import { LiquidGradientShader } from './shader.js';

export type { ColorStop } from '../shared/color.js';

export interface LiquidGradientProps {
  stops?: ColorStop[];
  angle?: AnimatableProp<number>;
  repeat?: AnimatableProp<number>;
  softness?: AnimatableProp<number>;
  swirl?: AnimatableProp<number>;
  scale?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  seed?: number;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

const DEFAULT_STOPS: ColorStop[] = [
  { color: 'oklch(0.303 0.152 265.847)' },
  { color: 'oklch(0.460 0.248 293.328)' },
  { color: 'oklch(0.720 0.250 320)' },
];

export function LiquidGradient({
  stops = DEFAULT_STOPS,
  angle = 0,
  repeat = 2,
  softness = 1,
  swirl = 0.9,
  scale = 1.5,
  speed = 0.15,
  seed = 0,
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: LiquidGradientProps) {
  return (
    <LiquidGradientShader
      angle={angle}
      colorSpace={colorSpace}
      hueInterpolation={hueInterpolation}
      repeat={repeat}
      scale={scale}
      seed={seed}
      softness={softness}
      speed={speed}
      stops={stops}
      swirl={swirl}
    />
  );
}
