import { mx_noise_float } from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export function simplexNoise(p: TSLNode): ShaderNodeObject<Node> {
  return mx_noise_float(p);
}
