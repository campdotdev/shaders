import type { ShaderNodeObject } from 'three/tsl';
import {
  add,
  Break,
  ceil,
  clamp,
  float,
  Fn,
  fract,
  If,
  int,
  length,
  Loop,
  max,
  mix,
  mul,
  pow,
  select,
  sin,
  sub,
  vec2,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import { stableHash, stableHashUint } from '../stable-hash/stable-hash.js';

type LoopVars = Record<string, ShaderNodeObject<Node>>;

export interface MetaballsOptions {
  count?: TSLNode | number;
  size?: TSLNode | number;
  sizeVariation?: TSLNode | number;
  spread?: TSLNode | number;
  time?: TSLNode | number;
  seed?: TSLNode | number;
}

export interface MetaballsResult {
  field: ShaderNodeObject<Node>;
  blend: ShaderNodeObject<Node>;
}

export const MAX_BLOBS = 20;

const HASH_DOMAIN_OFFSET = 512;

const TWO_PI = Math.PI * 2;

const FIELD_REACH = 2.65;
const EXPONENT_MAX = 45;
const EXPONENT_SPAN = 40;
const ROAM_EXTENT = 0.8;
const MIN_ROAM = 0.4;
const FAST_WEIGHT = 0.35;

export function metaballs(p: TSLNode, options: MetaballsOptions = {}): MetaballsResult {
  const count = clamp(float(options.count ?? 8), 1, MAX_BLOBS);
  const size = clamp(float(options.size ?? 0.5), 0, 1);
  const sizeVariation = clamp(float(options.sizeVariation ?? 0), 0, 1);
  const spread = clamp(float(options.spread ?? 0.5), 0, 1);
  const time = float(options.time ?? 0);
  const seed = float(options.seed ?? 0);

  const seedHash = stableHashUint(add(seed, HASH_DOMAIN_OFFSET));

  const compute = Fn(() => {
    const fieldSum = float(0).toVar();
    const blendSum = float(0).toVar();

    Loop({ start: 0, end: int(MAX_BLOBS), name: 'i', condition: '<' }, ({ i }: LoopVars) => {
      If(float(i).greaterThanEqual(ceil(count)), () => {
        Break();
      });

      const blobSeed = stableHashUint(float(i).toUint().add(seedHash));
      const colorHash = stableHash(blobSeed);
      const sizeHash = stableHash(blobSeed.add(1));
      const roamHash = vec2(stableHash(blobSeed.add(2)), stableHash(blobSeed.add(3)));
      const slowPhase = vec2(stableHash(blobSeed.add(4)), stableHash(blobSeed.add(5))).mul(TWO_PI);
      const fastPhase = vec2(stableHash(blobSeed.add(6)), stableHash(blobSeed.add(7))).mul(TWO_PI);

      const slowSwing = sin(add(time, slowPhase));
      const fastSwing = sin(add(time.mul(2), fastPhase));
      const wander = add(slowSwing.mul(1 - FAST_WEIGHT), fastSwing.mul(FAST_WEIGHT));

      const roamRadius = roamHash
        .mul(1 - MIN_ROAM)
        .add(MIN_ROAM)
        .mul(mul(spread, ROAM_EXTENT));
      const blobPos = wander.mul(roamRadius).toVar();

      const nearness = clamp(sub(1, length(sub(p, blobPos)).div(FIELD_REACH)), 0, 1);

      const partialFade = select(float(i).greaterThan(count.sub(1)), fract(count), float(1));

      const blobSize = size.mul(mix(float(1), sizeHash, sizeVariation));
      const exponent = sub(EXPONENT_MAX, blobSize.mul(EXPONENT_SPAN));
      const shape = pow(nearness, exponent).mul(partialFade).toVar();

      fieldSum.addAssign(shape);
      blendSum.addAssign(colorHash.mul(shape));
    });

    const blend = blendSum.div(max(fieldSum, 1e-4));

    return vec2(fieldSum, blend);
  });

  const result = compute();

  return { field: result.x, blend: result.y };
}
