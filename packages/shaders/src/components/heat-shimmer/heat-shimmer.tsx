'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { isHeatShimmerIdle } from './idle.js';
import { HeatShimmerShader } from './shader.js';

export interface HeatShimmerProps {
  strength?: AnimatableProp<number>;
  scale?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  band?: boolean;
  bandPosition?: AnimatableProp<number>;
  bandHeight?: AnimatableProp<number>;
  bandFeather?: AnimatableProp<number>;
}

export function HeatShimmer({
  strength = 0.5,
  scale = 12,
  speed = 1,
  band = false,
  bandPosition = 0.5,
  bandHeight = 0.3,
  bandFeather = 0.5,
}: HeatShimmerProps) {
  useStaticSceneHint(isHeatShimmerIdle({ strength, speed }));

  return (
    <HeatShimmerShader
      band={band}
      bandFeather={bandFeather}
      bandHeight={bandHeight}
      bandPosition={bandPosition}
      scale={scale}
      speed={speed}
      strength={strength}
    />
  );
}
