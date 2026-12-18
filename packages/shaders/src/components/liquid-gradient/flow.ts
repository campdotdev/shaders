import type { ShaderNodeObject } from 'three/tsl';
import {
  cos,
  float,
  floor,
  Fn,
  fract,
  Loop,
  sign,
  sin,
  texture,
  uint,
  type uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { HalfFloatType, LinearFilter, type Node } from 'three/webgpu';

import { createTexturePass, stableHashUint, type TSLNode } from '../../engine.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';

export const FLOW_PERIOD = 8;

const FLOW_TEXELS = 256;

const SMALL_EDDY_FREQUENCY = 2;

const SMALL_EDDY_STRENGTH = 0.45;

const SLIDE_RATE = 1;

const SLIDE_DIRECTION = [0.8, 0.6] as const;

const TWO_PI = Math.PI * 2;

function cornerArrow(
  column: ShaderNodeObject<Node>,
  rowWord: ShaderNodeObject<Node>,
  phase: ShaderNodeObject<Node>,
) {
  const cornerWord = stableHashUint(column.toUint().add(rowWord));
  const startAngle = cornerWord
    .shiftRight(uint(16))
    .toFloat()
    .mul(TWO_PI / 65536);

  const signedSpin = cornerWord
    .bitAnd(uint(0xffff))
    .toFloat()
    .mul(2 / 65536)
    .sub(1);
  const spin = signedSpin.add(sign(signedSpin).mul(0.5));
  const angle = startAngle.add(phase.mul(spin));

  return vec2(cos(angle), sin(angle));
}

export function wrapIndex(index: ShaderNodeObject<Node>, period: number) {
  return index.sub(floor(index.div(period)).mul(period));
}

function wrapCell(index: ShaderNodeObject<Node>) {
  return wrapIndex(index, FLOW_PERIOD);
}

function gradientNoise(
  point: TSLNode,
  seedWord: ShaderNodeObject<Node>,
  phase: ShaderNodeObject<Node>,
) {
  const cell = floor(point);
  const local = fract(point);

  const fade = local
    .mul(local)
    .mul(local)
    .mul(local.mul(local.mul(6).sub(15)).add(10));
  const fadeSlope = local
    .mul(local)
    .mul(30)
    .mul(local.mul(local.sub(2)).add(1));

  const lowerRow = stableHashUint(wrapCell(cell.y).toUint().add(seedWord));
  const upperRow = stableHashUint(wrapCell(cell.y.add(1)).toUint().add(seedWord));
  const leftColumn = wrapCell(cell.x);
  const rightColumn = wrapCell(cell.x.add(1));
  const arrowA = cornerArrow(leftColumn, lowerRow, phase);
  const arrowB = cornerArrow(rightColumn, lowerRow, phase);
  const arrowC = cornerArrow(leftColumn, upperRow, phase);
  const arrowD = cornerArrow(rightColumn, upperRow, phase);

  const voteA = arrowA.dot(local);
  const voteB = arrowB.dot(local.sub(vec2(1, 0)));
  const voteC = arrowC.dot(local.sub(vec2(0, 1)));
  const voteD = arrowD.dot(local.sub(vec2(1, 1)));

  const cross = voteA.sub(voteB).sub(voteC).add(voteD);
  const value = voteA
    .add(fade.x.mul(voteB.sub(voteA)))
    .add(fade.y.mul(voteC.sub(voteA)))
    .add(fade.x.mul(fade.y).mul(cross));

  const arrowCross = arrowA.sub(arrowB).sub(arrowC).add(arrowD);
  const slope = arrowA
    .add(arrowB.sub(arrowA).mul(fade.x))
    .add(arrowC.sub(arrowA).mul(fade.y))
    .add(arrowCross.mul(fade.x.mul(fade.y)))
    .add(fadeSlope.mul(fade.yx.mul(cross).add(vec2(voteB, voteC)).sub(voteA)));

  return { value, slope };
}

export interface FlowInputs {
  seed: TSLNode;
  phase: TSLNode;
}

function flowVelocity(point: TSLNode, { seed, phase }: FlowInputs) {
  const broadSeed = stableHashUint(float(seed));
  const smallSeed = stableHashUint(broadSeed);
  const phaseNode = float(phase);

  const slideDistance = phaseNode.mul(SLIDE_RATE);
  const readPoint = vec2(point).sub(
    vec2(slideDistance.mul(SLIDE_DIRECTION[0]), slideDistance.mul(SLIDE_DIRECTION[1])),
  );

  const broadSlope = gradientNoise(readPoint, broadSeed, phaseNode).slope;
  const smallSlope = gradientNoise(readPoint.mul(SMALL_EDDY_FREQUENCY), smallSeed, phaseNode).slope;

  const slope = broadSlope.add(smallSlope.mul(SMALL_EDDY_STRENGTH * SMALL_EDDY_FREQUENCY));

  return vec2(slope.y, slope.x.negate());
}

export type FlowUniforms = { [Input in keyof FlowInputs]: ReturnType<typeof uniform<number>> };

export type VelocityAt = (point: ShaderNodeObject<Node>) => ShaderNodeObject<Node>;

export function inlineVelocity(inputs: FlowInputs): VelocityAt {
  return (point) => flowVelocity(point, inputs);
}

export interface FlowPass {
  velocityAt: VelocityAt;
  dispose: () => void;
}

export function createFlowPass(
  shaderContext: ShaderContextValue,
  inputs: FlowUniforms,
): FlowPass | null {
  const side = FLOW_TEXELS + 1;

  const velocityNode = Fn(() => {
    const point = uv()
      .mul(side)
      .sub(0.5)
      .mul(FLOW_PERIOD / FLOW_TEXELS);

    return vec4(flowVelocity(point, inputs), 0, 1);
  })();

  const pass = createTexturePass(shaderContext.renderer.three, velocityNode, {
    width: side,
    height: side,
    type: HalfFloatType,
    filter: LinearFilter,
  });
  const velocityTexture = pass.texture;

  if (velocityTexture === null) return null;

  const sources = [inputs.seed, inputs.phase];
  const drawnValues = sources.map(() => Number.NaN);
  const removePrePass = shaderContext.registerPrePass(() => {
    if (sources.every((source, index) => source.value === drawnValues[index])) return;
    sources.forEach((source, index) => {
      drawnValues[index] = source.value;
    });
    pass.render();
  });

  return {
    velocityAt: (point) => {
      const periodFraction = fract(point.mul(1 / FLOW_PERIOD));
      const coordinate = periodFraction.mul(FLOW_TEXELS).add(0.5).div(side);

      return texture(velocityTexture, coordinate).xy;
    },
    dispose() {
      removePrePass();
      pass.dispose();
    },
  };
}

export type PathSampler = (offset: ShaderNodeObject<Node>) => ShaderNodeObject<Node>;

export interface TraceFlowOptions {
  steps: number;
  stepLength: TSLNode;
  velocityAt: VelocityAt;
  sampleAlongPath: () => PathSampler;
}

export function traceFlow(
  start: TSLNode,
  { steps, stepLength, velocityAt, sampleAlongPath }: TraceFlowOptions,
): ShaderNodeObject<Node> {
  return Fn(() => {
    const origin = vec2(start).toVar();
    const step = float(stepLength).toVar();
    const sampleAt = sampleAlongPath();

    const offset = vec2(0, 0).toVar();
    const colorSum = vec3(sampleAt(offset)).toVar();

    Loop(steps, () => {
      offset.subAssign(velocityAt(origin.add(offset)).mul(step));
      colorSum.addAssign(sampleAt(offset));
    });

    return colorSum.div(steps + 1);
  })();
}
