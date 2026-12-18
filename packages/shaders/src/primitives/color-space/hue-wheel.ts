import type { ShaderNodeObject } from 'three/tsl';
import { abs, clamp, fract, min, mix, step, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { ColorSpaceImpl } from './types.js';

export const DIVISION_EPSILON = 1e-10;

export function gammaRgbHue(c: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const p = mix(vec4(c.b, c.g, -1 / 3, 2 / 3), vec4(c.g, c.b, 0, -1 / 3), step(c.b, c.g));
  const q = mix(vec4(p.x, p.y, p.w, c.r), vec4(c.r, p.y, p.z, p.x), step(p.x, c.r));
  const chroma = q.x.sub(min(q.w, q.y));

  return abs(q.z.add(q.w.sub(q.y).div(chroma.mul(6).add(DIVISION_EPSILON))));
}

export function pureHueRgb(hue: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const ramp = abs(
    fract(vec3(hue).add(vec3(1, 2 / 3, 1 / 3)))
      .mul(6)
      .sub(vec3(3)),
  );

  return clamp(ramp.sub(vec3(1)), 0, 1);
}

export const lerpHueFirst: ColorSpaceImpl['lerp'] = (a, b, t, hue) =>
  vec3(hue(a.x, b.x, t, 1), mix(a.y, b.y, t), mix(a.z, b.z, t));
