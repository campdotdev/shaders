import { abs, float, mix, type ShaderNodeObject, smoothstep, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import { colorRamp, type TSLNode } from '../color-ramp/color-ramp.js';
import { parseColorString } from '../color-space/cpu-convert.js';

export type Position = ShaderNodeObject<Node>;
export type Sampler = (position: Position) => TSLNode;
export type PatternValue = TSLNode | number;
export type Pattern = ReturnType<typeof normalizedPattern>;

export function normalizedPattern(sample: Sampler) {
  return {
    sample,
    remap(min: PatternValue, max: PatternValue) {
      return (position: Position) => mix(float(min), float(max), sample(position));
    },
    palette(colors: readonly [string, string, ...string[]]) {
      const stops = colors.map((color, index) => ({
        color: vec3(...parseColorString(color)),
        position: index / (colors.length - 1),
      }));

      return (position: Position) => colorRamp(sample(position), stops, 'linear');
    },
  };
}

export function bandWeight(offset: TSLNode, radius: TSLNode | number) {
  return smoothstep(float(0), float(radius).max(1e-6), abs(offset)).oneMinus();
}
