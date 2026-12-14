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
  // colorRamp bakes stop colors and the color-space choice into the compiled
  // shader, so those changes need a remount rather than a uniform write.
  const remountKey = `${params.colorSpace}-${params.hueInterpolation}-${params.stops
    .map((stop) => `${stop.color}@${stop.position}`)
    .join(',')}`;

  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <RadialGradient
        angle={params.angle}
        center={params.center}
        colorSpace={params.colorSpace}
        hueInterpolation={params.hueInterpolation}
        key={remountKey}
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
