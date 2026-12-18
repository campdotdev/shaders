import { length, sin, smoothstep, sub } from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import { elapsedTime } from '../time/time.js';

export interface CursorRippleOptions {
  reach?: number;
  frequency?: number;
  speed?: number;
  amplitude?: number;
}

export function cursorRipple(
  p: TSLNode,
  center: TSLNode,
  opts: CursorRippleOptions = {},
): ShaderNodeObject<Node> {
  const reach = opts.reach ?? 0.4;
  const frequency = opts.frequency ?? 30;
  const speed = opts.speed ?? 6;
  const amplitude = opts.amplitude ?? 0.5;

  const d = length(sub(p, center));
  const wave = sin(d.mul(frequency).sub(elapsedTime.mul(speed)));
  const decay = smoothstep(reach, 0, d);

  return wave.mul(amplitude).mul(decay);
}
