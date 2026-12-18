import {
  cameraProjectionMatrix,
  float,
  length,
  max,
  modelViewMatrix,
  type ShaderNodeObject,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
  viewport,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import { strandAttributes } from './strand-attributes.js';
import { MIN_STRAND_HALF_WIDTH } from './strand-profile.js';

type TSLValue = ShaderNodeObject<Node>;

export type StrandPath = (along: TSLValue, across: TSLValue, seed: TSLValue) => TSLNode;

export interface ExtrudeStrandOptions {
  strandWidth: TSLNode | number;
}

export interface ExtrudeStrandResult {
  position: TSLValue;
  distance: TSLValue;
}

const TANGENT_STEP = 0.001;

export function extrudeStrand(
  path: StrandPath,
  options: ExtrudeStrandOptions,
): ExtrudeStrandResult {
  const { across, seed, along, side } = strandAttributes();

  const project = (at: TSLValue) =>
    cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(vec3(path(at, across, seed)), 1));

  const center = project(along).toVar();
  const before = project(along.sub(TANGENT_STEP));
  const after = project(along.add(TANGENT_STEP));

  const pixelRatio = uniform(1).onRenderUpdate(({ renderer }) => renderer?.getPixelRatio() ?? 1);
  const canvasSize = vec4(viewport).zw.div(pixelRatio).toVar();

  const toPixels = (clip: TSLValue) => clip.xy.div(clip.w).mul(canvasSize).mul(0.5);

  const travel = toPixels(after).sub(toPixels(before)).toVar();
  const tangent = travel.div(max(length(travel), 1e-6));
  const normal = vec2(tangent.y.negate(), tangent.x);

  const halfWidth = max(float(options.strandWidth).mul(0.5), MIN_STRAND_HALF_WIDTH);
  const edgeDistance = side.mul(halfWidth);

  const push = normal.mul(edgeDistance).div(canvasSize).mul(2).mul(center.w);
  const position = vec4(center.xy.add(push), center.zw);

  const distance = varying(edgeDistance.mul(center.w)).div(varying(center.w));

  return { position, distance };
}
