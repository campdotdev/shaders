'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { PaletteMapShader } from './shader.js';

const DEFAULT_COLORS = [
  'oklch(0.25 0.06 280)',
  'oklch(0.45 0.16 320)',
  'oklch(0.68 0.18 40)',
  'oklch(0.90 0.12 90)',
];

export interface PaletteMapProps {
  colors?: string[];
  pixelSize?: AnimatableProp<number>;
  spread?: AnimatableProp<number>;
}

export function PaletteMap({
  colors = DEFAULT_COLORS,
  pixelSize = 2,
  spread = 0.5,
}: PaletteMapProps) {
  return <PaletteMapShader colors={colors} pixelSize={pixelSize} spread={spread} />;
}
