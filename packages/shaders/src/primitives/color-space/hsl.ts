import type { ShaderNodeObject } from 'three/tsl';
import { abs, clamp, max, min, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import { DIVISION_EPSILON, gammaRgbHue, lerpHueFirst, pureHueRgb } from './hue-wheel.js';
import { linearToSrgb, srgbToLinear } from './transfer.js';
import type { ColorSpaceImpl } from './types.js';

function gammaRgbToHsl(c: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const maxChannel = max(c.r, max(c.g, c.b));
  const minChannel = min(c.r, min(c.g, c.b));
  const lightness = maxChannel.add(minChannel).mul(0.5);
  const chroma = maxChannel.sub(minChannel);
  const saturation = chroma.div(abs(lightness.mul(2).sub(1)).oneMinus().add(DIVISION_EPSILON));

  return vec3(gammaRgbHue(c), saturation, lightness);
}

function hslToGammaRgb(hsl: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const hue = hsl.x;
  const saturation = hsl.y;
  const lightness = hsl.z;

  const chroma = abs(lightness.mul(2).sub(1)).oneMinus().mul(saturation);

  return pureHueRgb(hue).sub(0.5).mul(chroma).add(lightness);
}

export const hslSpace: ColorSpaceImpl = {
  fromLinear: (rgb) => gammaRgbToHsl(linearToSrgb(clamp(rgb, 0, 1))),
  toLinear: (hsl) => srgbToLinear(hslToGammaRgb(hsl)),
  lerp: lerpHueFirst,
};
