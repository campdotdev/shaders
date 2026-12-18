import { float, Fn, Loop, vec2, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from './nodes/gpu-function';
import { snoise3 } from './nodes/noise';

const STEPS = 6;

const SLOPE_STEP = 0.01;

const FLOW_OFFSET = [37.13, 71.29] as const;

export interface SwirlInputs {
  amount: Node;
  eddiesPerUnit: Node;
  time: Node;
}

export function swirl(point: TSLNode, { amount, eddiesPerUnit, time }: SwirlInputs): TSLNode {
  return Fn(() => {
    const traced = vec2(point).toVar();
    const stepLength = float(amount).div(STEPS).toVar();
    const frequency = float(eddiesPerUnit).toVar();
    const depth = float(time).toVar();

    Loop(STEPS, () => {
      const noisePoint = traced
        .mul(frequency)
        .add(vec2(...FLOW_OFFSET))
        .toVar();
      const here = snoise3(vec3(noisePoint, depth));
      const right = snoise3(vec3(noisePoint.add(vec2(SLOPE_STEP, 0)), depth));
      const up = snoise3(vec3(noisePoint.add(vec2(0, SLOPE_STEP)), depth));
      const velocity = vec2(up.sub(here), here.sub(right)).div(SLOPE_STEP);

      traced.subAssign(velocity.mul(stepLength));
    });

    return traced;
  })();
}
