import { clamp, exp, float, max, type ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export const MIN_STRAND_HALF_WIDTH = 1.5;

const DEVIATIONS_TO_EDGE = 3;

export function strandProfile(
  distance: TSLNode | number,
  strandWidth: TSLNode | number,
): ShaderNodeObject<Node> {
  const halfWidth = float(strandWidth).mul(0.5);
  const drawnHalfWidth = max(halfWidth, MIN_STRAND_HALF_WIDTH);

  const deviation = drawnHalfWidth.div(DEVIATIONS_TO_EDGE);
  const offset = float(distance).div(deviation);
  const bell = exp(offset.mul(offset).mul(-0.5));

  const dim = clamp(halfWidth.div(MIN_STRAND_HALF_WIDTH), 0, 1);

  return bell.mul(dim);
}
