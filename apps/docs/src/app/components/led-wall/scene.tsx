'use client';

import type { ReactNode } from 'react';

import { LedWall, MeshGradient, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { INITIAL, type LedWallParams } from './params';

export default function LedWallScene({
  params = INITIAL,
  children,
  paused,
}: {
  params?: LedWallParams;
  children?: ReactNode;
  paused?: boolean;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS} paused={paused}>
      <MeshGradient />
      <LedWall
        bleed={params.bleed}
        dotSize={params.dotSize}
        flicker={params.flicker}
        spacing={params.spacing}
        speed={params.speed}
        swell={params.swell}
        swellCenter="cursor"
        swellRadius={params.swellRadius}
        variation={params.variation}
      />
      {children}
    </ShaderScene>
  );
}
