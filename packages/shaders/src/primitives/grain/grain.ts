import { float, screenCoordinate } from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import { stableHash, stableHashUint } from '../stable-hash/stable-hash.js';

export function grain(
  intensity: TSLNode | number,
  timeOffset: TSLNode | number = 0,
): ShaderNodeObject<Node> {
  const pixel = screenCoordinate.xy.floor();
  const column = pixel.x.toUint();
  const row = pixel.y.toUint();

  const frameHash = stableHashUint(float(timeOffset));
  const rowHash = stableHashUint(row.add(frameHash));
  const seed = column.add(rowHash);

  return stableHash(seed).sub(0.5).mul(intensity);
}
