'use client';

import type { ReactNode } from 'react';

import { Bloom, ShaderScene } from '@camp-dev/shaders';

import neonMotel from '@/components/photo/neon-motel.webp';
import { PhotoSource, usePhoto } from '@/components/photo/photo-source';
import { PREVIEW_FPS } from '@/lib/preview-fps';

import { type BloomParams, INITIAL } from './params';

export default function BloomScene({
  params = INITIAL,
  children,
}: {
  params?: BloomParams;
  children?: ReactNode;
} = {}) {
  const photo = usePhoto(neonMotel);

  if (!photo) return null;

  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      <PhotoSource photo={photo} />
      <Bloom radius={params.radius} strength={params.strength} threshold={params.threshold} />
      {children}
    </ShaderScene>
  );
}
