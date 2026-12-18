'use client';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { type RibbonMode, RibbonShader } from './shader.js';

export type { RibbonMode } from './shader.js';

export interface RibbonProps {
  strandCount?: number;
  strandWidth?: AnimatableProp<number>;
  colors?: readonly [string, string];
  stripeCount?: AnimatableProp<number>;
  stripeDrift?: AnimatableProp<number>;
  mode?: RibbonMode;
  width?: AnimatableProp<number>;
  swing?: AnimatableProp<number>;
  wavelength?: AnimatableProp<number>;
  angle?: AnimatableProp<number>;
  twist?: AnimatableProp<number>;
  curl?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  twistRoll?: AnimatableProp<number>;
  depthContrast?: AnimatableProp<number>;
  hoverPulse?: boolean;
  pressPulse?: boolean;
  intro?: boolean;
}

const DEFAULT_COLORS: readonly [string, string] = ['oklch(0.62 0.24 295)', 'oklch(0.68 0.19 250)'];

export function Ribbon({
  strandCount = 64,
  strandWidth = 3,
  colors = DEFAULT_COLORS,
  stripeCount = 2,
  stripeDrift = 1,
  mode = 'glow',
  width = 0.25,
  swing = 0.15,
  wavelength = 1.6,
  angle = 12,
  twist = 0.8,
  curl = 0.3,
  speed = 1,
  twistRoll = 0.12,
  depthContrast = 0.7,
  hoverPulse = false,
  pressPulse = false,
  intro = true,
}: RibbonProps) {
  return (
    <RibbonShader
      angle={angle}
      colors={colors}
      curl={curl}
      depthContrast={depthContrast}
      hoverPulse={hoverPulse}
      intro={intro}
      mode={mode}
      pressPulse={pressPulse}
      speed={speed}
      strandCount={strandCount}
      strandWidth={strandWidth}
      stripeCount={stripeCount}
      stripeDrift={stripeDrift}
      swing={swing}
      twist={twist}
      twistRoll={twistRoll}
      wavelength={wavelength}
      width={width}
    />
  );
}
