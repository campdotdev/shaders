import type { ShaderNodeObject } from 'three/tsl';
import {
  add,
  clamp,
  float,
  floor,
  Fn,
  fract,
  If,
  int,
  Loop,
  min,
  mul,
  normalize,
  sin,
  sub,
  vec2,
  vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import { stableHash, stableHashUint } from '../stable-hash/stable-hash.js';

type LoopVars = Record<string, ShaderNodeObject<Node>>;

export interface VoronoiCellsOptions {
  time?: TSLNode | number;
  jitter?: TSLNode | number;
  drift?: TSLNode | number;
}

export interface VoronoiCellsResult {
  edgeDistance: ShaderNodeObject<Node>;
  seedOffset: ShaderNodeObject<Node>;
  hash: ShaderNodeObject<Node>;
}

const HASH_DOMAIN_OFFSET = 512;

const TWO_PI = Math.PI * 2;

export function voronoiCells(p: TSLNode, options: VoronoiCellsOptions = {}): VoronoiCellsResult {
  const time = options.time ?? 0;
  const jitter = clamp(float(options.jitter ?? 1), 0, 1);
  const drift = clamp(float(options.drift ?? 0), 0, 1);

  const cellRandom = (cell: ShaderNodeObject<Node>) => {
    const shifted = add(cell, HASH_DOMAIN_OFFSET);
    const rowHash = stableHashUint(shifted.y);
    const cellWord = stableHashUint(shifted.x.toUint().add(rowHash)).toVar();
    const cellHash = cellWord.toFloat().mul(1 / 2 ** 32);
    const homeOffset = vec2(stableHash(cellWord), stableHash(cellWord.add(1)));
    const orbitPhase = vec2(stableHash(cellWord.add(2)), stableHash(cellWord.add(3)));

    return { cellHash, homeOffset, orbitPhase };
  };

  const seedInCell = (cell: ShaderNodeObject<Node>) => {
    const { cellHash, homeOffset, orbitPhase } = cellRandom(cell);
    const amplitude = mul(drift, 0.5);
    const anchorRoom = sub(0.5, amplitude);
    const anchor = add(0.5, mul(sub(homeOffset, 0.5).mul(2), mul(anchorRoom, jitter)));
    const orbit = sin(add(float(time), mul(orbitPhase, TWO_PI)));
    const seedPos = add(anchor, mul(orbit, amplitude)).toVar();

    return { cellHash, seedPos };
  };

  const compute = Fn(() => {
    const cellCoord = floor(p).toVar();
    const localPos = fract(p).toVar();

    const closestDist = float(8).toVar();
    const closestOffset = vec2(0, 0).toVar();
    const closestCell = vec2(0, 0).toVar();
    const closestHash = float(0).toVar();

    Loop({ start: -1, end: int(1), name: 'j', condition: '<=' }, ({ j }: LoopVars) => {
      Loop({ start: -1, end: int(1), name: 'i', condition: '<=' }, ({ i }: LoopVars) => {
        const neighbor = vec2(float(i), float(j)).toVar();
        const { cellHash, seedPos } = seedInCell(add(cellCoord, neighbor));
        const toSeed = add(neighbor, seedPos).sub(localPos).toVar();
        const dist = toSeed.dot(toSeed).toVar();

        If(dist.lessThan(closestDist), () => {
          closestDist.assign(dist);
          closestOffset.assign(toSeed);
          closestCell.assign(neighbor);
          closestHash.assign(cellHash);
        });
      });
    });

    const edgeDistance = float(8).toVar();

    Loop({ start: -2, end: int(2), name: 'j', condition: '<=' }, ({ j }: LoopVars) => {
      Loop({ start: -2, end: int(2), name: 'i', condition: '<=' }, ({ i }: LoopVars) => {
        const neighbor = add(closestCell, vec2(float(i), float(j))).toVar();
        const { seedPos } = seedInCell(add(cellCoord, neighbor));
        const toSeed = add(neighbor, seedPos).sub(localPos).toVar();
        const between = sub(toSeed, closestOffset).toVar();

        If(between.dot(between).greaterThan(1e-5), () => {
          const bisectorDist = add(closestOffset, toSeed).mul(0.5).dot(normalize(between));

          edgeDistance.assign(min(edgeDistance, bisectorDist));
        });
      });
    });

    return vec4(edgeDistance, closestOffset, closestHash);
  });

  const cells = compute();

  return { edgeDistance: cells.x, seedOffset: cells.yz, hash: cells.w };
}
