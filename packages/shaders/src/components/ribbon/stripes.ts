import {
  abs,
  float,
  Fn,
  fract,
  max,
  min,
  type ShaderNodeObject,
  smoothstep,
  vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../../engine.js';
import { oklabToLinear } from '../../primitives/color-space/oklab.js';

type TSLValue = ShaderNodeObject<Node>;

export interface StripeInputs {
  first: TSLNode;
  second: TSLNode;
  stripeCount: TSLNode;
  drift: TSLNode;
}

const DEEP_SHADE = 0.6;

const STRIPE_SOFTNESS = 0.6;

export function stripeColor(
  across: TSLValue,
  { first, second, stripeCount, drift }: StripeInputs,
): TSLValue {
  const firstLab = vec3(first);
  const secondLab = vec3(second);

  const deepLab = firstLab.mul(DEEP_SHADE);

  const hold = min(abs(stripeCount), 1);
  const place = fract(across.mul(stripeCount).sub(hold.mul(drift))).mul(3);

  const firstCloseness = max(min(place, float(3).sub(place)).oneMinus(), 0);
  const secondCloseness = max(abs(place.sub(1)).oneMinus(), 0);
  const deepCloseness = max(abs(place.sub(2)).oneMinus(), 0);

  const halfSpan = float(STRIPE_SOFTNESS).mul(0.5);
  const low = float(0.5).sub(halfSpan);
  const high = float(0.5).add(halfSpan);
  const firstWeight = smoothstep(low, high, firstCloseness);
  const secondWeight = smoothstep(low, high, secondCloseness);
  const deepWeight = smoothstep(low, high, deepCloseness);

  const total = firstWeight.add(secondWeight).add(deepWeight);

  const blend = firstLab
    .mul(firstWeight)
    .add(secondLab.mul(secondWeight))
    .add(deepLab.mul(deepWeight))
    .div(total);

  return Fn(() => {
    const lab = vec3(0).toVar();

    lab.assign(blend);

    return oklabToLinear(lab);
  })();
}
