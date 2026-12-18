import type { ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export type ColorSpace = 'linear' | 'oklab' | 'oklch' | 'lch' | 'hsl' | 'hsv';

export type HueInterpolation = 'shorter' | 'longer' | 'increasing' | 'decreasing';

export type ArcHueFn = (
  h1: ShaderNodeObject<Node>,
  h2: ShaderNodeObject<Node>,
  t: TSLNode,
  period: number,
) => ShaderNodeObject<Node>;

export interface ColorSpaceImpl {
  fromLinear(rgb: ShaderNodeObject<Node>): ShaderNodeObject<Node>;
  toLinear(coords: ShaderNodeObject<Node>): ShaderNodeObject<Node>;
  lerp(
    a: ShaderNodeObject<Node>,
    b: ShaderNodeObject<Node>,
    t: TSLNode,
    hue: ArcHueFn,
  ): ShaderNodeObject<Node>;
}
