'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { ColorStop } from '../shared/color.js';
import { AuroraShader } from './shader.js';

export type { ColorStop } from '../shared/color.js';

const DEFAULT_STOPS: ColorStop[] = [
  { color: 'oklch(0.863 0.320 145.897)', position: 0 },
  { color: 'oklch(0.720 0.178 175)', position: 0.35 },
  { color: 'oklch(0.720 0.184 235)', position: 0.7 },
  { color: 'oklch(0.650 0.309 343.895)', position: 1 },
];

export interface AuroraProps {
  stops?: ColorStop[];
  intensity?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  waviness?: AnimatableProp<number>;
  coverage?: AnimatableProp<number>;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

export function Aurora({
  stops = DEFAULT_STOPS,
  intensity = 1,
  speed = 1,
  waviness = 1,
  coverage = 1,
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: AuroraProps) {
  return (
    <AuroraShader
      colorSpace={colorSpace}
      coverage={coverage}
      hueInterpolation={hueInterpolation}
      intensity={intensity}
      speed={speed}
      stops={stops}
      waviness={waviness}
    />
  );
}
