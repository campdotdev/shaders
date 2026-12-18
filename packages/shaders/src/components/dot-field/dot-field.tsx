'use client';

import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { DotShape } from './marks.js';
import { DotFieldShader } from './shader.js';

export type { DotShape, SvgMarkup } from './marks.js';

export interface DotFieldProps {
  shape?: DotShape | readonly DotShape[];
  spacing?: AnimatableProp<number>;
  dotSize?: AnimatableProp<number>;
  color?: string;
  speed?: AnimatableProp<number>;
  amplitude?: AnimatableProp<number>;
  wavelength?: AnimatableProp<number>;
  decay?: AnimatableProp<number>;
  center?: PositionProp;
}

export function DotField({
  shape = 'circle',
  spacing = 30,
  dotSize = 3,
  color = '#8B918C',
  speed = 0.45,
  amplitude = 0.15,
  wavelength = 150,
  decay = 0.65,
  center = [0.5, 0.5],
}: DotFieldProps) {
  return (
    <DotFieldShader
      amplitude={amplitude}
      center={center}
      color={color}
      decay={decay}
      dotSize={dotSize}
      shape={shape}
      spacing={spacing}
      speed={speed}
      wavelength={wavelength}
    />
  );
}
