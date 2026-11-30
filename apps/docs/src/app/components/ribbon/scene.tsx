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
      <Ribbon
        angle={params.angle}
        curl={params.curl}
        depthContrast={params.depthContrast}
        speed={params.speed}
        strandCount={params.strandCount}
        strandWidth={params.strandWidth}
        swing={params.swing}
        tuning={params.tuning}
        twist={params.twist}
        twistRoll={params.twistRoll}
        wavelength={params.wavelength}
        width={params.width}
      />
      {children}
    </ShaderScene>
  );
}
