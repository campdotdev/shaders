'use client';

import type { ReactNode } from 'react';

import { Dissolve, MeshGradient, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { type DissolveParams, INITIAL } from './params';

export default function DissolveScene({
  params = INITIAL,
  children,
}: {
  params?: DissolveParams;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <MeshGradient />
      <Dissolve pixelSize={params.pixelSize} progress={params.progress} />
      {children}
    </ShaderScene>
  );
}
