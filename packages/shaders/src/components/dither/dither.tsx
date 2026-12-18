'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { type DitherPattern, DitherShader } from './shader.js';

export type { DitherPattern } from './shader.js';

export interface DitherProps {
  pixelSize?: AnimatableProp<number>;
  levels?: AnimatableProp<number>;
  spread?: AnimatableProp<number>;
  threshold?: AnimatableProp<number>;
  pattern?: DitherPattern;
}

export function Dither({
  pixelSize = 2,
  levels = 4,
  spread = 0.5,
  threshold = 1,
  pattern = 'bayer-8x8',
}: DitherProps) {
  return (
    <DitherShader
      levels={levels}
      pattern={pattern}
      pixelSize={pixelSize}
      spread={spread}
      threshold={threshold}
    />
  );
}
