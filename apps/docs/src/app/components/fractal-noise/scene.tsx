'use client';

import type { ReactNode } from 'react';

import { type ColorStop, FractalNoise, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { INITIAL, type Params } from './params';

export default function FractalNoiseScene({
  params = INITIAL,
  children,
}: {
  params?: Params;
  children?: ReactNode;
} = {}) {
  const stops: ColorStop[] = params.stops;

  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <FractalNoise
        angle={params.angle}
        balance={params.balance}
        colorSpace={params.colorSpace}
        contrast={params.contrast}
        detail={params.detail}
        hueInterpolation={params.hueInterpolation}
        octaves={params.octaves}
        scale={params.scale}
        seed={params.seed}
        softness={params.softness}
        speed={params.speed}
        stops={stops}
        stretch={params.stretch}
        style={params.style}
      />
      {children}
    </ShaderScene>
  );
}
