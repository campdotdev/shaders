'use client';

import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { GodRaysShader } from './shader.js';

const DEFAULT_COLORS = ['oklch(0.80 0.12 250)', 'oklch(0.70 0.16 300)', 'oklch(0.75 0.14 345)'];

export interface GodRaysProps {
  colors?: string[];
  center?: PositionProp;
  angle?: AnimatableProp<number>;
  spread?: AnimatableProp<number>;
  radius?: AnimatableProp<number>;
  density?: AnimatableProp<number>;
  diffusion?: AnimatableProp<number>;
  patchiness?: AnimatableProp<number>;
  glowRadius?: AnimatableProp<number>;
  glowIntensity?: AnimatableProp<number>;
  intensity?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
}

export function GodRays({
  colors = DEFAULT_COLORS,
  center = [0.5, -0.05],
  angle = 270,
  spread = 360,
  radius = 2,
  density = 32,
  diffusion = 0.9,
  patchiness = 0.4,
  glowRadius = 0.6,
  glowIntensity = 0.7,
  intensity = 1,
  speed = 1,
}: GodRaysProps) {
  return (
    <GodRaysShader
      angle={angle}
      center={center}
      colors={colors}
      density={density}
      diffusion={diffusion}
      glowIntensity={glowIntensity}
      glowRadius={glowRadius}
      intensity={intensity}
      patchiness={patchiness}
      radius={radius}
      speed={speed}
      spread={spread}
    />
  );
}
