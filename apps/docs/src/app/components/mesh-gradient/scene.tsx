'use client';

import type { ReactNode } from 'react';

import { MeshGradient, type Palette, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { INITIAL, type Params } from './params';

const FALLBACK_COLOR = 'oklch(0.6 0.15 250)';

const toPalette = (colors: readonly string[]): Palette => {
  const [first, second, third, fourth] = colors;

  return [
    first ?? FALLBACK_COLOR,
    second ?? FALLBACK_COLOR,
    third ?? FALLBACK_COLOR,
    fourth ?? FALLBACK_COLOR,
  ];
};

export default function MeshGradientScene({
  params = INITIAL,
  children,
  paused,
}: {
  params?: Params;
  children?: ReactNode;
  paused?: boolean;
} = {}) {
  const [paletteA, paletteB] = params.palettes;

  return (
    <ShaderScene maxFPS={PREVIEW_FPS} paused={paused}>
      <MeshGradient
        amplitude={params.amplitude}
        colorSpace={params.colorSpace}
        cycleEase={params.cycleEase}
        cycleSpeed={params.cycleSpeed}
        frequency={params.frequency}
        hueInterpolation={params.hueInterpolation}
        palettes={[toPalette(paletteA), toPalette(paletteB)]}
        speed={params.speed}
      />
      {children}
    </ShaderScene>
  );
}
