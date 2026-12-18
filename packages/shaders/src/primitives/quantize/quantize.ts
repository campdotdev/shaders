import type { ShaderNodeObject } from 'three/tsl';
import { greaterThan, max, select, sub } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export function quantize(
  t: ShaderNodeObject<Node>,
  steps: number | TSLNode,
  threshold: number | TSLNode = 0.5,
): ShaderNodeObject<Node> {
  if (typeof steps === 'number' && steps <= 1) {
    return t.mul(0);
  }
  const denominator = typeof steps === 'number' ? steps - 1 : max(sub(steps, 1), 1e-4);

  const quantized = t.mul(denominator).add(threshold).floor().div(denominator);

  if (typeof steps === 'number') {
    return quantized;
  }

  return select(greaterThan(steps, 1), quantized, t.mul(0));
}
