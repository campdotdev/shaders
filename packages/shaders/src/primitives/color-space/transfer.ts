import type { ShaderNodeObject } from 'three/tsl';
import { mix, pow, step } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export function srgbToLinear(srgb: TSLNode): ShaderNodeObject<Node> {
  const value = pow(srgb, 1);
  const lowSegment = value.div(12.92);
  const highSegment = pow(value.add(0.055).div(1.055), 2.4);

  return mix(lowSegment, highSegment, step(0.04045, value));
}

export function linearToSrgb(linear: TSLNode): ShaderNodeObject<Node> {
  const value = pow(linear, 1);
  const lowSegment = value.mul(12.92);
  const highSegment = pow(value, 1 / 2.4)
    .mul(1.055)
    .sub(0.055);

  return mix(lowSegment, highSegment, step(0.0031308, value));
}
