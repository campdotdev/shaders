import {
  dot,
  exp2,
  float,
  fract,
  Loop,
  mix,
  screenCoordinate,
  type ShaderNodeObject,
  smoothstep,
  vec3,
  vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

import { STEP_COUNT } from './sky.js';

type TSLValue = ShaderNodeObject<Node>;

const hashNoise = (point: TSLValue): TSLValue => {
  const spread = fract(vec3(point.x, point.y, point.x).mul(0.1031));
  const mixed = spread.add(dot(spread, vec3(spread.y, spread.z, spread.x).add(33.33)));

  return fract(mixed.x.add(mixed.y).mul(mixed.z));
};

const filaments = (sum: TSLValue): TSLValue => float(1).div(sum.mul(20).pow(1.3)).clamp(0, 1);

export function integrateCurtains(
  fieldAt: (stepIndex: TSLValue, jitter: TSLValue) => TSLValue,
  sliceColorAt: (stepIndex: TSLValue) => TSLValue,
) {
  const jitterSeed = hashNoise(screenCoordinate.xy).toVar();

  const accumulated = vec4(0).toVar();
  const runningAverage = vec4(0).toVar();

  Loop(STEP_COUNT, ({ i }: { i: TSLValue }) => {
    const stepIndex = float(i);

    const jitter = jitterSeed.mul(0.006).mul(smoothstep(0, 15, stepIndex));

    const fieldValue = filaments(fieldAt(stepIndex, jitter));

    const sliceColor = sliceColorAt(stepIndex);

    const slice = vec4(sliceColor.mul(fieldValue), fieldValue);

    runningAverage.assign(mix(runningAverage, slice, 0.5));

    const extinction = exp2(stepIndex.mul(-0.065).sub(2.5));

    accumulated.addAssign(runningAverage.mul(extinction).mul(smoothstep(0, 5, stepIndex)));
  });

  return accumulated;
}
