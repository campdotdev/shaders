import { abs, length, max, min, vec2 } from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

const HALF_SQRT_2 = Math.SQRT1_2;

function signedDistanceFieldBox(
  q: ShaderNodeObject<Node>,
  halfSize: ShaderNodeObject<Node>,
): ShaderNodeObject<Node> {
  const edgeOffset = abs(q).sub(halfSize);
  const outside = length(max(edgeOffset, 0));
  const inside = min(max(edgeOffset.x, edgeOffset.y), 0);

  return outside.add(inside);
}

export function signedDistanceFieldCross(
  p: TSLNode,
  armHalfLength: TSLNode | number,
  armHalfThickness: TSLNode | number,
): ShaderNodeObject<Node> {
  const point = vec2(0, 0).add(p);
  const rotated = vec2(point.x.add(point.y), point.x.sub(point.y)).mul(HALF_SQRT_2);

  const armAlongX = signedDistanceFieldBox(rotated, vec2(armHalfLength, armHalfThickness));
  const armAlongY = signedDistanceFieldBox(rotated, vec2(armHalfThickness, armHalfLength));

  return min(armAlongX, armAlongY);
}
