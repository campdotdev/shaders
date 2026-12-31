import { cos, float, fract, mul, type ShaderNodeObject, sin, vec2 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

type TSLValue = ShaderNodeObject<Node>;

const OCTAVES = 5;
const INITIAL_GAIN = 1.8;
const DECAY = 0.42;

export const RIDGE_MAX = (0.5 * INITIAL_GAIN * DECAY * (1 - DECAY ** OCTAVES)) / (1 - DECAY);

const triangleWave = (value: TSLNode): TSLValue => fract(value).sub(0.5).abs();

const triangleWave2 = (point: TSLValue): TSLValue =>
  vec2(
    triangleWave(point.x).add(triangleWave(point.y)),
    triangleWave(point.y.add(triangleWave(point.x))),
  );

interface Rotation {
  cosine: TSLValue;
  sine: TSLValue;
}

const rotateBy = (point: TSLValue, { cosine, sine }: Rotation): TSLValue =>
  vec2(point.x.mul(cosine).sub(point.y.mul(sine)), point.x.mul(sine).add(point.y.mul(cosine)));

const rotate2d = (point: TSLValue, angle: TSLNode): TSLValue =>
  rotateBy(point, { cosine: cos(angle), sine: sin(angle) });

export function ridges(phase: TSLNode, waviness: TSLNode) {
  const warpPhase = mul(phase, 0.02);
  const domainPhase = mul(phase, 0.01);
  const warpRotation = { cosine: cos(warpPhase).toVar(), sine: sin(warpPhase).toVar() };
  const domainRotation = { cosine: cos(domainPhase).toVar(), sine: sin(domainPhase).toVar() };

  return (coords: TSLValue): TSLValue => {
    let ridgeGain = INITIAL_GAIN;
    let warpGain = 2.5;
    let sum: TSLValue = float(0);
    let point = rotate2d(coords, coords.x.mul(0.06));
    let warpPoint = point;

    for (let octave = 0; octave < OCTAVES; octave += 1) {
      const warp = rotateBy(
        triangleWave2(warpPoint.mul(1.85)).mul(0.75).mul(waviness),
        warpRotation,
      );

      point = point.sub(warp.div(warpGain));

      warpPoint = warpPoint.mul(1.3);
      warpGain *= 0.45;
      ridgeGain *= DECAY;
      point = point.mul(sum.sub(1).mul(0.02).add(1.21));

      sum = sum.add(triangleWave(point.x.add(triangleWave(point.y))).mul(ridgeGain));
      point = rotateBy(point, domainRotation);
    }

    return sum;
  };
}
