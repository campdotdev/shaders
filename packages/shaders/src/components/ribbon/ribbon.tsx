'use client';

// Public face of the Ribbon: owns the props, their JSDoc, and their
// defaults, then delegates to RibbonShader (./shader.tsx), which draws a
// band of fine strands that waves along its length and turns over on
// itself. Where the ribbon turns edge-on, its strands crowd into a bright
// knot. Mount it inside a <ShaderScene>.
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { RibbonShader } from './shader.js';

export interface RibbonProps {
  /**
   * How many strands the ribbon has, a whole number above 0. A change
   * rebuilds the strands' mesh. Defaults to 64.
   */
  strandCount?: number;
  /**
   * How thick one strand is, in CSS pixels, from edge to edge. Its bright
   * core is about 40% of that. Below 3 a strand keeps its width and dims
   * instead. Defaults to 3. Accepts a static value or an animation signal.
   */
  strandWidth?: AnimatableProp<number>;
}

export function Ribbon({ strandCount = 64, strandWidth = 3 }: RibbonProps) {
  return <RibbonShader strandCount={strandCount} strandWidth={strandWidth} />;
}
