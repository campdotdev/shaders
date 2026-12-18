'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { VignetteShader } from './shader.js';

export interface VignetteProps {
  intensity?: AnimatableProp<number>;
  feather?: AnimatableProp<number>;
  center?: PositionProp;
  radius?: AnimatableProp<number>;
  color?: string;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

export function Vignette({
  intensity = 0.3,
  feather = 0.6,
  center = [0.5, 0.5],
  radius = 0.7,
  color = 'oklch(0.05 0.022 0)',
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: VignetteProps) {
  return (
    <VignetteShader
      center={center}
      color={color}
      colorSpace={colorSpace}
      feather={feather}
      hueInterpolation={hueInterpolation}
      intensity={intensity}
      radius={radius}
    />
  );
}
