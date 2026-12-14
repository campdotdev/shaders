'use client';

import type { ReactNode } from 'react';

import { LedWall, MeshGradient, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { INITIAL, type LedWallParams } from './params';

/**
 * The wall swells toward the pointer through the `"cursor"` shorthand. While
 * the pointer is off the canvas, and until its first move, LedWall parks the
 * swell below the canvas, so the demo and the poster rendered from this scene
 * show no swell.
 */
export default function LedWallScene({
  params = INITIAL,
  children,
  paused,
}: {
  params?: LedWallParams;
  children?: ReactNode;
  /**
   * Freezes the scene on its current frame, passed to ShaderScene. A homepage
   * favorite pauses it once the pointer and keyboard focus have both left
   * its card.
   */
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
