import {
  abs,
  Break,
  float,
  Fn,
  If,
  Loop,
  max,
  min,
  normalize,
  type ShaderNodeObject,
  step,
  vec2,
  vec3,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { Ray } from '../camera-ray/camera-ray.js';
import type { TSLNode } from '../color-ramp/color-ramp.js';

type TSLValue = ShaderNodeObject<Node>;

export type HeightFunction = (groundPoint: TSLValue) => TSLNode;

export interface MarchHeightMapOptions {
  steps: number;
  maxDistance?: TSLNode | number;
  stepScale?: TSLNode | number;
  normalOffset?: TSLNode | number;
  maxHeight?: TSLNode | number;
}

export interface MarchHeightMapResult {
  hit: TSLValue;
  distance: TSLValue;
  position: TSLValue;
  normal: TSLValue;
}

const STOP_PRECISION = 0.001;

const HIT_TOLERANCE = 0.02;

const REFINE_STEPS = 8;

export function marchHeightMap(
  ray: { [Field in keyof Ray]: TSLNode },
  height: HeightFunction,
  options: MarchHeightMapOptions,
): MarchHeightMapResult {
  const { steps } = options;

  if (!Number.isInteger(steps) || steps < 1) {
    throw new RangeError(`marchHeightMap: steps must be a whole number above 0, got ${steps}`);
  }

  const maxDistance = float(options.maxDistance ?? 100);
  const stepScale = float(options.stepScale ?? 0.5);
  const normalOffset = float(options.normalOffset ?? 0.01);
  const heightAt = (groundPoint: TSLValue) => float(height(groundPoint));

  const march = Fn(() => {
    const origin = vec3(ray.origin).toVar();
    const direction = vec3(ray.direction).toVar();

    const clearanceAt = (along: TSLValue) => {
      const point = origin.add(direction.mul(along));

      return point.y.sub(heightAt(vec2(point.x, point.z)));
    };

    const travelled = float(0).toVar();

    const reach = float(maxDistance).toVar();

    if (options.maxHeight !== undefined) {
      const drop = origin.y.sub(float(options.maxHeight)).toVar();

      If(direction.y.lessThan(0), () => {
        travelled.assign(min(max(drop, 0).div(direction.y.negate()), maxDistance));
      })
        .ElseIf(drop.greaterThan(0), () => {
          reach.assign(0);
        })
        .ElseIf(direction.y.greaterThan(1e-6), () => {
          reach.assign(min(reach, drop.negate().div(direction.y)));
        });
    }

    const above = float(0).toVar();

    const measuredAbove = float(0).toVar();

    const crossed = float(0).toVar();

    Loop(steps, () => {
      const clearance = clearanceAt(travelled).toVar();

      If(clearance.lessThan(travelled.mul(STOP_PRECISION)), () => {
        Break();
      });

      above.assign(travelled);
      measuredAbove.assign(1);

      travelled.addAssign(clearance.mul(stepScale));

      If(travelled.greaterThan(reach), () => {
        Break();
      });
    });

    If(clearanceAt(travelled).lessThan(0), () => {
      crossed.assign(measuredAbove);

      const below = travelled.toVar();

      Loop(REFINE_STEPS, () => {
        const middle = above.add(below).mul(0.5).toVar();

        If(clearanceAt(middle).lessThan(0), () => {
          below.assign(middle);
        }).Else(() => {
          above.assign(middle);
        });
      });

      travelled.assign(above);
    });

    return vec3(travelled, crossed, reach);
  })().toVar();

  const distance = march.x;
  const crossed = march.y;
  const reach = march.z;

  const position = vec3(ray.origin).add(vec3(ray.direction).mul(distance)).toVar();
  const endClearance = position.y.sub(heightAt(vec2(position.x, position.z))).toVar();
  const nearGround = step(0, endClearance).mul(step(endClearance, distance.mul(HIT_TOLERANCE)));
  const hit = step(distance, reach).mul(max(crossed, nearGround));

  const offset = max(abs(normalOffset), 1e-5);
  const ground = vec2(position.x, position.z);
  const alongX = vec2(offset, 0);
  const alongZ = vec2(0, offset);
  const riseX = heightAt(ground.add(alongX)).sub(heightAt(ground.sub(alongX)));
  const riseZ = heightAt(ground.add(alongZ)).sub(heightAt(ground.sub(alongZ)));
  const normal = normalize(vec3(riseX.negate(), offset.mul(2), riseZ.negate()));

  return { hit, distance, position, normal };
}
