'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { ColorStop } from '../shared/color.js';
import { LinearGradientShader } from './shader.js';

export type { ColorStop } from '../shared/color.js';

export interface LinearGradientProps {
  stops?: ColorStop[];
  angle?: AnimatableProp<number>;
  center?: PositionProp;
  repeat?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

const DEFAULT_STOPS: ColorStop[] = [
  { color: 'oklch(0.650 0.212 293.328)' },
  { color: 'oklch(0.460 0.211 320)' },
  { color: 'oklch(0.346 0.121 343.895)' },
];

export function LinearGradient({
  stops = DEFAULT_STOPS,
  angle = 0,
  center = [0.5, 0.5],
  repeat = 1,
  speed = 0,
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: LinearGradientProps) {
  return (
    <LinearGradientShader
      angle={angle}
      center={center}
      colorSpace={colorSpace}
      hueInterpolation={hueInterpolation}
      repeat={repeat}
      speed={speed}
      stops={stops}
    />
  );
}
