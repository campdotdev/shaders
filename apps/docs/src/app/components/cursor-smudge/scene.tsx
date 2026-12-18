'use client';

import type { ReactNode } from 'react';

import { CursorSmudge, LiquidGradient, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { type CursorSmudgeParams, INITIAL } from './params';

export default function CursorSmudgeScene({
  params = INITIAL,
  children,
}: {
  params?: CursorSmudgeParams;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS} scrollPush>
      <LiquidGradient speed={0} />
      <CursorSmudge decay={params.decay} radius={params.radius} strength={params.strength} />
      {children}
    </ShaderScene>
  );
}
