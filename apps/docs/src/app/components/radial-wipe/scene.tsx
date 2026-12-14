'use client';

import type { ReactNode } from 'react';

import { MeshGradient, RadialWipe, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { INITIAL, type RadialWipeParams } from './params';

export default function RadialWipeScene({
  params = INITIAL,
  children,
}: {
  params?: RadialWipeParams;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <MeshGradient />
      <RadialWipe center={params.center} feather={params.feather} progress={params.progress} />
      {children}
    </ShaderScene>
  );
}
