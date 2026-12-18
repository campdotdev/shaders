'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { ColorStop } from '../shared/color.js';
import { VoronoiShader } from './shader.js';

export type { ColorStop } from '../shared/color.js';

export interface VoronoiProps {
  stops?: ColorStop[];
  steps?: AnimatableProp<number>;
  shading?: AnimatableProp<number>;
  scale?: AnimatableProp<number>;
  seed?: number;
  speed?: AnimatableProp<number>;
  irregularity?: AnimatableProp<number>;
  drift?: AnimatableProp<number>;
  borderColor?: string;
  borderWidth?: AnimatableProp<number>;
  borderSoftness?: AnimatableProp<number>;
  glow?: AnimatableProp<number>;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

const DEFAULT_STOPS: ColorStop[] = [
  { color: 'oklch(0.196 0.025 235)' },
  { color: 'oklch(0.346 0.198 265.847)' },
  { color: 'oklch(0.460 0.248 293.328)' },
  { color: 'oklch(0.720 0.250 320)' },
];

export function Voronoi({
  stops = DEFAULT_STOPS,
  steps = 0,
  shading = 0,
  scale = 5,
  seed = 0,
  speed = 0.2,
  irregularity = 1,
  drift = 0.5,
  borderColor = 'oklch(0.145 0.02 265)',
  borderWidth = 0.4,
  borderSoftness = 0,
  glow = 0.66,
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: VoronoiProps) {
  return (
    <VoronoiShader
      borderColor={borderColor}
      borderSoftness={borderSoftness}
      borderWidth={borderWidth}
      colorSpace={colorSpace}
      drift={drift}
      glow={glow}
      hueInterpolation={hueInterpolation}
      irregularity={irregularity}
      scale={scale}
      seed={seed}
      shading={shading}
      speed={speed}
      steps={steps}
      stops={stops}
    />
  );
}
