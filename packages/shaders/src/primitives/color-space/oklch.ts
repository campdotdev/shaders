import { labToPolar, lerpHueLast, polarToLab } from './lab-polar.js';
import { linearToOklab, oklabToLinear } from './oklab.js';
import type { ColorSpaceImpl } from './types.js';

export const oklchSpace: ColorSpaceImpl = {
  fromLinear: (rgb) => labToPolar(linearToOklab(rgb)),
  toLinear: (lch) => oklabToLinear(polarToLab(lch)),
  lerp: lerpHueLast,
};
