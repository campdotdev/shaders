'use client';

import type { ReactNode } from 'react';

import { FractalNoise, PaletteMap, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { INITIAL, type PaletteMapParams } from './params';

const GRAY_STOPS = [{ color: 'oklch(0 0 0)' }, { color: 'oklch(1 0 0)' }];
const NOISE_CONTRAST = 3.5;

export default function PaletteMapScene({
  params = INITIAL,
  children,
}: {
  params?: PaletteMapParams;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <FractalNoise contrast={NOISE_CONTRAST} stops={GRAY_STOPS} />
      <PaletteMap colors={params.colors} pixelSize={params.pixelSize} spread={params.spread} />
      {children}
    </ShaderScene>
  );
}
