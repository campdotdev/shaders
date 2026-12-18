import { clamp, exp, float, max, type ShaderNodeObject, step } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export interface TravelingPulseOptions {
  tail: TSLNode | number;
  life: TSLNode | number;
}

export function travelingPulse(
  behind: TSLNode | number,
  age: TSLNode | number,
  options: TravelingPulseOptions,
): ShaderNodeObject<Node> {
  const distance = float(behind);

  const head = step(0, distance);

  const trail = exp(max(distance, 0).div(options.tail).negate());

  const fade = clamp(float(age).div(options.life).oneMinus(), 0, 1);

  return head.mul(trail).mul(fade);
}
