'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { DissolveShader } from './shader.js';

export interface DissolveProps {
  progress?: AnimatableProp<number>;
  pixelSize?: AnimatableProp<number>;
}

export function Dissolve({ progress = 1, pixelSize = 4 }: DissolveProps) {
  return <DissolveShader pixelSize={pixelSize} progress={progress} />;
}
