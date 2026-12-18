'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { type GrainBlend, GrainShader } from './shader.js';

export type { GrainBlend } from './shader.js';

export interface GrainProps {
  intensity?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  blend?: GrainBlend;
}

export function Grain({ intensity = 0.15, speed = 0.3, blend = 'additive' }: GrainProps) {
  return <GrainShader blend={blend} intensity={intensity} speed={speed} />;
}
