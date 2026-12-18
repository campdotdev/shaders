'use client';

import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { RadialWipeShader } from './shader.js';

export interface RadialWipeProps {
  progress?: AnimatableProp<number>;
  center?: PositionProp;
  feather?: AnimatableProp<number>;
}

export function RadialWipe({ progress = 1, center = [0.5, 0.5], feather = 0.15 }: RadialWipeProps) {
  return <RadialWipeShader center={center} feather={feather} progress={progress} />;
}
