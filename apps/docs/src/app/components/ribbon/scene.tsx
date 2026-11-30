'use client';

import type { ReactNode } from 'react';

import { Ribbon, ShaderScene } from '@camp-dev/shaders';

import { INITIAL, type RibbonParams } from './params';

export default function RibbonScene({
  params = INITIAL,
  children,
}: {
  params?: RibbonParams;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene>
      <Ribbon strandCount={params.strandCount} strandWidth={params.strandWidth} />
      {children}
    </ShaderScene>
  );
}
