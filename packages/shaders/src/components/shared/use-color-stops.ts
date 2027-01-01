'use client';

import type { ColorRampStop } from '../../engine.js';
import {
  type ColorRevision,
  useColorUniforms,
} from '../../react/hooks/use-color-uniforms/use-color-uniforms.js';
import { type ColorStop, stopPositions } from './color.js';

export interface ColorStops {
  stopsKey: string;
  rampStops: () => ColorRampStop[];
  revision: ColorRevision;
}

export function useColorStops(stops: ColorStop[]): ColorStops {
  const { colorUniforms, revision } = useColorUniforms(stops.map(({ color }) => color));
  const positions = stopPositions(stops);

  return {
    stopsKey: positions.join('|'),
    rampStops: () =>
      colorUniforms().map((color, index) => ({ color, position: positions[index] ?? 0 })),
    revision,
  };
}
