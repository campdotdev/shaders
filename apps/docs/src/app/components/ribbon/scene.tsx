'use client';

import type { ReactNode } from 'react';

import { LinearGradient, Ribbon, ShaderScene } from '@camp-dev/shaders';

import { INITIAL, type RibbonParams } from './params';

// The paper under the ribbon in ink mode: an off-white that darkens a
// little toward the bottom. Ink needs something light beneath it to show,
// and the page behind the canvas is dark. Hoisted so the array is the same
// one on every render.
const PAPER = [{ color: 'oklch(0.97 0.012 90)' }, { color: 'oklch(0.92 0.02 90)' }];

export default function RibbonScene({
  params = INITIAL,
  children,
}: {
  params?: RibbonParams;
  children?: ReactNode;
} = {}) {
  return (
    <ShaderScene>
      {params.mode === 'ink' ? <LinearGradient angle={270} stops={PAPER} /> : null}
      {/* TEMPORARY: the key remounts the Ribbon when Replay is pressed. */}
      <Ribbon
        angle={params.angle}
        colors={params.colors}
        curl={params.curl}
        depthContrast={params.depthContrast}
        hoverPulse={params.hoverPulse}
        intro={params.intro}
        key={params.introReplay}
        mode={params.mode}
        speed={params.speed}
        strandCount={params.strandCount}
        strandWidth={params.strandWidth}
        stripeCount={params.stripeCount}
        stripeDrift={params.stripeDrift}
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
