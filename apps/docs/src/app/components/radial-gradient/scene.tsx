'use client';

import type { ReactNode } from 'react';

import { RadialGradient, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { INITIAL, type Params } from './params';

export default function RadialGradientScene({
  params = INITIAL,
  children,
}: {
  params?: Params;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <RadialGradient
        angle={params.angle}
        center={params.center}
        colorSpace={params.colorSpace}
        hueInterpolation={params.hueInterpolation}
        radius={params.radius}
        repeat={params.repeat}
        speed={params.speed}
        stops={params.stops}
        stretch={params.stretch}
      />
      {children}
    </ShaderScene>
  );
}
