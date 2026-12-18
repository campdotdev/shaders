import type { ShaderNodeObject } from 'three/tsl';
import {
  abs,
  clamp,
  cos,
  dot,
  float,
  fract,
  fwidth,
  max,
  mix,
  pow,
  select,
  sin,
  smoothstep,
  vec2,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

export interface FluteSurfaceOptions {
  fluteWidth?: TSLNode | number;
  angle?: TSLNode | number;
  refraction?: TSLNode | number;
  crossSection?: TSLNode | number;
}

export interface FluteSurfaceResult {
  bend: ShaderNodeObject<Node>;
  slope: ShaderNodeObject<Node>;
  fromCenter: ShaderNodeObject<Node>;
  steepness: ShaderNodeObject<Node>;
}

const PRISM_EXPONENT = 1 / 16;
const FLAT_EXPONENT = 16;
const GROOVE_SMOOTHING = 1;

export function fluteSurface(
  position: TSLNode,
  options: FluteSurfaceOptions = {},
): FluteSurfaceResult {
  const fluteWidth = max(float(options.fluteWidth ?? 40), 1e-4);
  const angle = float(options.angle ?? 90);
  const refraction = float(options.refraction ?? 1);
  const crossSection = clamp(float(options.crossSection ?? 0.5), 0, 1);

  const angleRadians = angle.mul(Math.PI / 180);
  const across = vec2(sin(angleRadians), cos(angleRadians).negate());

  const flutePhase = dot(position, across).div(fluteWidth);
  const ramp = fract(flutePhase.add(0.5));

  const fromCenter = abs(ramp.mul(2).sub(1));

  const rampPerPixel = max(fwidth(flutePhase).mul(GROOVE_SMOOTHING), 1e-5);

  const distanceToGroove = abs(ramp.sub(0.5)).sub(0.5);
  const grooveBlend = smoothstep(rampPerPixel.negate(), rampPerPixel, distanceToGroove);
  const smoothRamp = mix(ramp, ramp.oneMinus(), grooveBlend);

  const fluteOffset = smoothRamp.mul(2).sub(1);

  const dialFromRound = crossSection.mul(2).sub(1);
  const exponentEnd = select(
    dialFromRound.lessThan(0),
    float(PRISM_EXPONENT),
    float(FLAT_EXPONENT),
  );
  const exponent = pow(exponentEnd, abs(dialFromRound));

  const shapedSlope = fluteOffset.mul(pow(max(fromCenter, 1e-5), exponent.sub(1)));

  const ridgeBlend = smoothstep(0, rampPerPixel.mul(2), abs(fluteOffset));
  const slopeAmount = shapedSlope.mul(ridgeBlend);
  const slope = across.mul(slopeAmount);

  const steepness = pow(fromCenter, exponent).mul(smoothstep(0, rampPerPixel.mul(2), fromCenter));

  const bend = slope.mul(refraction).mul(fluteWidth.mul(0.5));

  return { bend, slope, fromCenter, steepness };
}
