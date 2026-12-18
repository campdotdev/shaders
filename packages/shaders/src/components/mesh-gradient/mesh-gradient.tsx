'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { Palette } from '../shared/color.js';
import { MeshGradientShader } from './shader.js';

export type { Palette } from '../shared/color.js';

export interface MeshGradientProps {
  speed?: AnimatableProp<number>;
  frequency?: AnimatableProp<number>;
  amplitude?: AnimatableProp<number>;
  cycleSpeed?: AnimatableProp<number>;
  cycleEase?: AnimatableProp<number>;
  palettes?: [Palette, Palette];
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

const DEFAULT_PALETTES: [Palette, Palette] = [
  [
    'oklch(0.863 0.221 175)',
    'oklch(0.650 0.256 145.897)',
    'oklch(0.460 0.107 235)',
    'oklch(0.346 0.198 265.847)',
  ],
  [
    'oklch(0.863 0.185 85)',
    'oklch(0.720 0.203 55)',
    'oklch(0.549 0.239 25)',
    'oklch(0.395 0.153 343.895)',
  ],
];

export function MeshGradient({
  speed = 2,
  frequency = 5,
  amplitude = 30,
  cycleSpeed = 0.5,
  cycleEase = 0.6,
  palettes = DEFAULT_PALETTES,
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: MeshGradientProps) {
  return (
    <MeshGradientShader
      amplitude={amplitude}
      colorSpace={colorSpace}
      cycleEase={cycleEase}
      cycleSpeed={cycleSpeed}
      frequency={frequency}
      hueInterpolation={hueInterpolation}
      palettes={palettes}
      speed={speed}
    />
  );
}
