'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { CursorTrailShader } from './shader.js';

export interface CursorTrailProps {
  radius?: AnimatableProp<number>;
  intensity?: AnimatableProp<number>;
  decay?: AnimatableProp<number>;
  hold?: boolean;
  grow?: AnimatableProp<number>;
  smoothing?: AnimatableProp<number>;
}

export function CursorTrail({
  radius = 0.1,
  intensity = 0.5,
  decay = 0.75,
  hold = false,
  grow = 0.3,
  smoothing = 0.05,
}: CursorTrailProps) {
  return (
    <CursorTrailShader
      decay={decay}
      grow={grow}
      hold={hold}
      intensity={intensity}
      radius={radius}
      smoothing={smoothing}
    />
  );
}
