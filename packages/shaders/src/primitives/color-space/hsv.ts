import type { ShaderNodeObject } from 'three/tsl';
import { clamp, max, min, mix, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import { DIVISION_EPSILON, gammaRgbHue, lerpHueFirst, pureHueRgb } from './hue-wheel.js';
import { linearToSrgb, srgbToLinear } from './transfer.js';
import type { ColorSpaceImpl } from './types.js';

function gammaRgbToHsv(c: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const value = max(c.r, max(c.g, c.b));
  const chroma = value.sub(min(c.r, min(c.g, c.b)));
  const saturation = chroma.div(value.add(DIVISION_EPSILON));

  return vec3(gammaRgbHue(c), saturation, value);
}

function hsvToGammaRgb(hsv: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const hue = hsv.x;
  const saturation = hsv.y;
  const value = hsv.z;

  return mix(vec3(1), pureHueRgb(hue), saturation).mul(value);
}

export const hsvSpace: ColorSpaceImpl = {
  fromLinear: (rgb) => gammaRgbToHsv(linearToSrgb(clamp(rgb, 0, 1))),
  toLinear: (hsv) => srgbToLinear(hsvToGammaRgb(hsv)),
  lerp: lerpHueFirst,
};
