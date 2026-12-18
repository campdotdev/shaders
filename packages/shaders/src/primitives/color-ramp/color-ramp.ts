import type { ShaderNodeObject } from 'three/tsl';
import { clamp, div, sub, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import { hueArcInterpolators } from '../color-space/hue.js';
import { colorSpaces } from '../color-space/registry.js';
import type { ColorSpace, HueInterpolation } from '../color-space/types.js';

export type TSLNode = Node | ShaderNodeObject<Node>;

export interface ColorRampStop {
  color: TSLNode;
  position: number;
}

export function colorRamp(
  t: TSLNode,
  stops: ColorRampStop[],
  colorSpace: ColorSpace = 'linear',
  hueInterpolation: HueInterpolation = 'shorter',
): ShaderNodeObject<Node> {
  const space = colorSpaces[colorSpace];
  const hue = hueArcInterpolators[hueInterpolation];
  const first = stops[0];

  if (first === undefined) return vec3(0, 0, 0);

  const firstCoords = space.fromLinear(vec3(first.color));

  if (stops.length === 1) return space.toLinear(firstCoords);

  let resultCoords = firstCoords;

  for (let i = 1; i < stops.length; i += 1) {
    const previousStop = stops[i - 1];
    const next = stops[i];

    if (previousStop === undefined || next === undefined) continue;

    const previousPosition = previousStop.position;
    const positionSpan = next.position - previousPosition;

    if (positionSpan <= 0) continue;

    const localT = clamp(div(sub(t, previousPosition), positionSpan), 0, 1);
    const nextCoords = space.fromLinear(vec3(next.color));

    resultCoords = space.lerp(resultCoords, nextCoords, localT, hue);
  }

  return space.toLinear(resultCoords);
}
