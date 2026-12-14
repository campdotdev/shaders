'use client';

import type { ReactNode } from 'react';

import { Aurora, type ColorStop, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { type AuroraParams, INITIAL } from './params';

export default function AuroraScene({
  params = INITIAL,
  children,
  paused,
}: {
  params?: AuroraParams;
  children?: ReactNode;
  /**
   * Freezes the scene on its current frame, passed to ShaderScene. The
   * homepage hero pauses it while a favorite plays (home-hero/hero-pause.ts).
   */
  paused?: boolean;
} = {}) {
  const stops: ColorStop[] = params.stops.map((stop) => ({
    color: stop.color,
    position: stop.position,
  }));

  return (
    <ShaderScene maxFPS={PREVIEW_FPS} paused={paused}>
      <Aurora
        colorSpace={params.colorSpace}
        coverage={params.coverage}
        hueInterpolation={params.hueInterpolation}
        intensity={params.intensity}
        speed={params.speed}
        stops={stops}
        waviness={params.waviness}
      />
      {children}
    </ShaderScene>
  );
}
