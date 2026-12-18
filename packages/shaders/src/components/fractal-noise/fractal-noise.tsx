'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { ColorStop } from '../shared/color.js';
import { FractalNoiseShader, type FractalNoiseStyle } from './shader.js';
import { STYLE_DIAL_DEFAULTS } from './style-dial-defaults.js';

export type { ColorStop } from '../shared/color.js';
export type { FractalNoiseStyle } from './shader.js';

export interface FractalNoiseProps {
  style?: FractalNoiseStyle;
  stops?: ColorStop[];
  scale?: AnimatableProp<number>;
  angle?: AnimatableProp<number>;
  stretch?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  octaves?: number;
  detail?: AnimatableProp<number>;
  contrast?: AnimatableProp<number>;
  balance?: AnimatableProp<number>;
  softness?: AnimatableProp<number>;
  seed?: number;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

const DEFAULT_STOPS: ColorStop[] = [
  { color: 'oklch(0.196 0.025 235)' },
  { color: 'oklch(0.346 0.198 265.847)' },
  { color: 'oklch(0.460 0.248 293.328)' },
  { color: 'oklch(0.720 0.250 320)' },
  { color: 'oklch(0.932 0.047 343.895)' },
];

export function FractalNoise({
  style = 'clouds',
  stops = DEFAULT_STOPS,
  scale = 3,
  angle = 0,
  stretch = 1,
  speed = 0.2,
  octaves = 4,
  detail = 0.5,
  contrast,
  balance,
  softness = 1,
  seed = 0,
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: FractalNoiseProps) {
  const styleDials = STYLE_DIAL_DEFAULTS[style];
  const resolvedContrast = contrast ?? styleDials.contrast;
  const resolvedBalance = balance ?? styleDials.balance;

  return (
    <FractalNoiseShader
      angle={angle}
      balance={resolvedBalance}
      colorSpace={colorSpace}
      contrast={resolvedContrast}
      detail={detail}
      hueInterpolation={hueInterpolation}
      octaves={octaves}
      scale={scale}
      seed={seed}
      softness={softness}
      speed={speed}
      stops={stops}
      stretch={stretch}
      style={style}
    />
  );
}
