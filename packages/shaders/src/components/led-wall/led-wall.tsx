'use client';

import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { LedWallShader } from './shader.js';

export interface LedWallProps {
  spacing?: AnimatableProp<number>;
  dotSize?: AnimatableProp<number>;
  bleed?: AnimatableProp<number>;
  panelColor?: string;
  variation?: AnimatableProp<number>;
  flicker?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  swellCenter?: PositionProp;
  swellRadius?: AnimatableProp<number>;
  swell?: AnimatableProp<number>;
}

export function LedWall({
  spacing = 8,
  dotSize = 4,
  bleed = 0,
  panelColor,
  variation = 0.5,
  flicker = 0.5,
  speed = 2.4,
  swellCenter = [0.5, 0.5],
  swellRadius = 0.6,
  swell = 0.85,
}: LedWallProps) {
  return (
    <LedWallShader
      bleed={bleed}
      dotSize={dotSize}
      flicker={flicker}
      panelColor={panelColor}
      spacing={spacing}
      speed={speed}
      swell={swell}
      swellCenter={swellCenter}
      swellRadius={swellRadius}
      variation={variation}
    />
  );
}
