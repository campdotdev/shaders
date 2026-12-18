import { length } from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export function signedDistanceFieldCircle(
  p: TSLNode,
  radius: TSLNode | number,
): ShaderNodeObject<Node> {
  return length(p).sub(radius);
}
