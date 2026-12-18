'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { CursorSmudgeShader } from './shader.js';

export interface CursorSmudgeProps {
  strength?: AnimatableProp<number>;
  radius?: AnimatableProp<number>;
  decay?: AnimatableProp<number>;
}

export function CursorSmudge({ strength = 0.12, radius = 0.18, decay = 0.4 }: CursorSmudgeProps) {
  return <CursorSmudgeShader decay={decay} radius={radius} strength={strength} />;
}
