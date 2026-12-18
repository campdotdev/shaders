import type { ShaderNodeObject } from 'three/tsl';
import { screenCoordinate, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import { ditherThreshold } from '../dither-pattern/dither-pattern.js';

export function dither(color: TSLNode, amount = 1 / 255): ShaderNodeObject<Node> {
  const threshold = ditherThreshold('bayer-8x8', vec2(screenCoordinate.xy)).sub(0.5);

  return vec4(vec3(color).add(threshold.mul(amount)), vec4(color).a);
}
