'use client';

import type { ReactNode } from 'react';

import { Dither, MeshGradient, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { type DitherParams, INITIAL } from './params';

export default function DitherScene({
  params = INITIAL,
  children,
  paused,
}: {
  params?: DitherParams;
  children?: ReactNode;
  paused?: boolean;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS} paused={paused}>
      <MeshGradient />
      <Dither
        levels={params.levels}
        pattern={params.pattern}
        pixelSize={params.pixelSize}
        spread={params.spread}
        threshold={params.threshold}
      />
      {children}
    </ShaderScene>
  );
}
