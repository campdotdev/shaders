import { add } from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export function displace(p: TSLNode, by: TSLNode): ShaderNodeObject<Node> {
  return add(p, by);
}
