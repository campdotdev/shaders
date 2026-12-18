'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { ColorStop } from '../shared/color.js';
import { RadialGradientShader } from './shader.js';

export type { ColorStop } from '../shared/color.js';

export interface RadialGradientProps {
  stops?: ColorStop[];
  center?: PositionProp;
  radius?: AnimatableProp<number>;
  stretch?: AnimatableProp<number>;
  angle?: AnimatableProp<number>;
  repeat?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

const DEFAULT_STOPS: ColorStop[] = [
  { color: 'oklch(0.720 0.281 343.895)' },
  { color: 'oklch(0.460 0.211 320)' },
  { color: 'oklch(0.303 0.152 265.847)' },
];

export function RadialGradient({
  stops = DEFAULT_STOPS,
  center = [0.5, 0.5],
  radius = 1,
  stretch = 1,
  angle = 0,
  repeat = 1,
  speed = 0,
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: RadialGradientProps) {
  return (
    <RadialGradientShader
      angle={angle}
      center={center}
      colorSpace={colorSpace}
      hueInterpolation={hueInterpolation}
      radius={radius}
      repeat={repeat}
      speed={speed}
      stops={stops}
      stretch={stretch}
    />
  );
}
