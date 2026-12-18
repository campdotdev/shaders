'use client';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import type { ColorStop } from '../shared/color.js';
import { BlobsShader } from './shader.js';

export type { ColorStop } from '../shared/color.js';

export interface BlobsProps {
  stops?: ColorStop[];
  count?: AnimatableProp<number>;
  size?: AnimatableProp<number>;
  sizeVariation?: AnimatableProp<number>;
  spread?: AnimatableProp<number>;
  softness?: AnimatableProp<number>;
  shading?: AnimatableProp<number>;
  center?: PositionProp;
  speed?: AnimatableProp<number>;
  seed?: number;
  colorSpace?: ColorSpace;
  hueInterpolation?: HueInterpolation;
}

const DEFAULT_STOPS: ColorStop[] = [
  { color: 'oklch(0.255 0.108 265.847)' },
  { color: 'oklch(0.346 0.198 265.847)' },
  { color: 'oklch(0.460 0.248 293.328)' },
  { color: 'oklch(0.720 0.250 320)' },
];

const DEFAULT_CENTER: readonly [number, number] = [0.5, 0.5];

export function Blobs({
  stops = DEFAULT_STOPS,
  count = 8,
  size = 0.6,
  sizeVariation = 0.5,
  spread = 0.8,
  softness = 0.4,
  shading = 0.5,
  center = DEFAULT_CENTER,
  speed = 0.2,
  seed = 0,
  colorSpace = 'oklab',
  hueInterpolation = 'shorter',
}: BlobsProps) {
  return (
    <BlobsShader
      center={center}
      colorSpace={colorSpace}
      count={count}
      hueInterpolation={hueInterpolation}
      seed={seed}
      shading={shading}
      size={size}
      sizeVariation={sizeVariation}
      softness={softness}
      speed={speed}
      spread={spread}
      stops={stops}
    />
  );
}
