'use client';

import type { ReactNode } from 'react';

import { Bloom, LinearGradient, Ribbon, ShaderScene } from '@camp-dev/shaders';

import { PREVIEW_FPS } from '@/lib/preview-fps';

import { INITIAL, type RibbonParams } from './params';

const PAPER = [{ color: 'oklch(0.97 0.012 90)' }, { color: 'oklch(0.92 0.02 90)' }];

export default function RibbonScene({
  params = INITIAL,
  children,
}: {
  params?: RibbonParams;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene maxFPS={PREVIEW_FPS}>
      {params.mode === 'ink' ? <LinearGradient angle={270} stops={PAPER} /> : null}
      <Ribbon
        angle={params.angle}
        colors={params.colors}
        curl={params.curl}
        depthContrast={params.depthContrast}
        hoverPulse={params.hoverPulse}
        intro={params.intro}
        mode={params.mode}
        pressPulse={params.pressPulse}
        speed={params.speed}
        strandCount={params.strandCount}
        strandWidth={params.strandWidth}
        stripeCount={params.stripeCount}
        stripeDrift={params.stripeDrift}
        swing={params.swing}
        twist={params.twist}
        twistRoll={params.twistRoll}
        wavelength={params.wavelength}
        width={params.width}
      />
      {params.mode === 'glow' ? <Bloom /> : null}
      {children}
    </ShaderScene>
  );
}
