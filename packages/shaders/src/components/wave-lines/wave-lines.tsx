'use client';

import type { ColorSpace } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { WaveLinesShader } from './shader.js';

export interface WaveLine {
  color?: string | string[];
}

export interface WaveLinesProps {
  lines?: WaveLine[];
  amplitude?: AnimatableProp<number>;
  frequency?: AnimatableProp<number>;
  speed?: AnimatableProp<number>;
  softness?: AnimatableProp<number>;
  brightness?: AnimatableProp<number>;
  opacity?: AnimatableProp<number>;
  thickness?: AnimatableProp<number>;
  baseline?: AnimatableProp<number>;
  braiding?: AnimatableProp<number>;
  breathing?: AnimatableProp<number>;
  flare?: AnimatableProp<number>;
  flareRadius?: AnimatableProp<number>;
  colorDrift?: AnimatableProp<number>;
  colorSpace?: ColorSpace;
}

const DEFAULT_LINES: WaveLine[] = [
  { color: ['oklch(0.863 0.083 235)', 'oklch(0.863 0.150 205)'] },
  { color: ['oklch(0.720 0.116 265.847)', 'oklch(0.720 0.184 235)'] },
  { color: ['oklch(0.650 0.169 265.847)', 'oklch(0.650 0.173 235)'] },
  { color: ['oklch(0.549 0.298 293.328)', 'oklch(0.549 0.248 265.847)'] },
  { color: ['oklch(0.460 0.248 293.328)', 'oklch(0.460 0.313 265.847)'] },
  { color: ['oklch(0.395 0.167 320)', 'oklch(0.395 0.196 293.328)'] },
  { color: ['oklch(0.346 0.132 320)', 'oklch(0.346 0.155 293.328)'] },
  { color: ['oklch(0.303 0.094 343.895)', 'oklch(0.303 0.102 320)'] },
];

export function WaveLines({
  lines = DEFAULT_LINES,
  amplitude = 0.2,
  frequency = 1,
  speed = 0.5,
  softness = 0.75,
  brightness = 1,
  opacity = 0.85,
  thickness = 3.75,
  baseline = 0,
  braiding = 0,
  breathing = 0.5,
  flare = 2,
  flareRadius = 0.92,
  colorDrift = 0.7,
  colorSpace = 'oklab',
}: WaveLinesProps) {
  const phase = useAnimatableSpeed(speed);

  return (
    <WaveLinesShader
      amplitude={amplitude}
      baseline={baseline}
      braiding={braiding}
      breathing={breathing}
      brightness={brightness}
      colorDrift={colorDrift}
      colorSpace={colorSpace}
      flare={flare}
      flareRadius={flareRadius}
      frequency={frequency}
      lines={lines}
      opacity={opacity}
      phase={phase}
      softness={softness}
      thickness={thickness}
    />
  );
}
