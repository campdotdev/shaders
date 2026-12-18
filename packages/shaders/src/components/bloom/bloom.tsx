'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { BloomShader } from './shader.js';

export interface BloomProps {
  threshold?: AnimatableProp<number>;
  radius?: AnimatableProp<number>;
  strength?: AnimatableProp<number>;
}

export function Bloom({ threshold = 0.3, radius = 0.5, strength = 0.7 }: BloomProps) {
  return <BloomShader radius={radius} strength={strength} threshold={threshold} />;
}
