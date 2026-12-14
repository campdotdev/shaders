'use client';

import type { ReactNode } from 'react';

import { Grain, LinearGradient, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { type GrainParams, INITIAL } from './params';

export default function GrainScene({
  params = INITIAL,
  children,
}: {
  params?: GrainParams;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <LinearGradient />
      <Grain blend={params.blend} intensity={params.intensity} speed={params.speed} />
      {children}
    </ShaderScene>
  );
}
