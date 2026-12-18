import { DataTexture, NearestFilter, RedFormat, RepeatWrapping, UnsignedByteType } from 'three';
import type { ShaderNodeObject } from 'three/tsl';
import { cos, floor, fract, texture } from 'three/tsl';
import type { Node } from 'three/webgpu';

import { stableHash, stableHashUint } from '../stable-hash/stable-hash.js';
import { BLUE_NOISE_SIZE, BLUE_NOISE_TILE } from './blue-noise-tile.js';

export type DitherPattern =
  | 'bayer-2x2'
  | 'bayer-4x4'
  | 'bayer-8x8'
  | 'dots'
  | 'lines'
  | 'white-noise'
  | 'blue-noise'
  | 'gradient-noise';

function bayer2(coord: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const cell = floor(coord);

  return fract(cell.x.mul(0.5).add(cell.y.mul(cell.y).mul(0.75)));
}

function bayer4(coord: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  return bayer2(coord.mul(0.5)).mul(0.25).add(bayer2(coord));
}

function bayer8(coord: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  return bayer4(coord.mul(0.5)).mul(0.25).add(bayer2(coord));
}

const HALFTONE_PERIOD = 6;
const HALFTONE_COS = Math.cos(Math.PI / 4);
const HALFTONE_SIN = Math.sin(Math.PI / 4);
const HALFTONE_FREQUENCY = (Math.PI * 2) / HALFTONE_PERIOD;

function dotScreen(coord: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const cell = floor(coord);
  const rotatedX = cell.x.mul(HALFTONE_COS).sub(cell.y.mul(HALFTONE_SIN));
  const rotatedY = cell.x.mul(HALFTONE_SIN).add(cell.y.mul(HALFTONE_COS));
  const wave = cos(rotatedX.mul(HALFTONE_FREQUENCY)).add(cos(rotatedY.mul(HALFTONE_FREQUENCY)));

  return wave.mul(0.25).add(0.5).clamp(0, 0.999);
}

function lineScreen(coord: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const cell = floor(coord);
  const across = cell.x.mul(HALFTONE_SIN).add(cell.y.mul(HALFTONE_COS));

  return cos(across.mul(HALFTONE_FREQUENCY)).mul(0.5).add(0.5).clamp(0, 0.999);
}

function whiteNoise(coord: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const cell = floor(coord);
  const column = cell.x.toUint();
  const rowHash = stableHashUint(cell.y.toUint());

  return stableHash(column.add(rowHash));
}

function gradientNoise(coord: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const cell = floor(coord);

  return fract(fract(cell.x.mul(0.06711056).add(cell.y.mul(0.00583715))).mul(52.9829189));
}

let blueNoiseTexture: DataTexture | null = null;

function getBlueNoiseTexture(): DataTexture {
  if (!blueNoiseTexture) {
    blueNoiseTexture = new DataTexture(
      BLUE_NOISE_TILE,
      BLUE_NOISE_SIZE,
      BLUE_NOISE_SIZE,
      RedFormat,
      UnsignedByteType,
    );
    blueNoiseTexture.wrapS = RepeatWrapping;
    blueNoiseTexture.wrapT = RepeatWrapping;
    blueNoiseTexture.minFilter = NearestFilter;
    blueNoiseTexture.magFilter = NearestFilter;
    blueNoiseTexture.needsUpdate = true;
  }

  return blueNoiseTexture;
}

function blueNoise(coord: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  const cell = floor(coord);
  const tileUv = fract(cell.add(0.5).div(BLUE_NOISE_SIZE));

  return texture(getBlueNoiseTexture(), tileUv).r;
}

export function ditherThreshold(
  pattern: DitherPattern,
  cellCoord: ShaderNodeObject<Node>,
): ShaderNodeObject<Node> {
  switch (pattern) {
    case 'bayer-2x2':
      return bayer2(cellCoord);
    case 'bayer-4x4':
      return bayer4(cellCoord);
    case 'bayer-8x8':
      return bayer8(cellCoord);
    case 'dots':
      return dotScreen(cellCoord);
    case 'lines':
      return lineScreen(cellCoord);
    case 'white-noise':
      return whiteNoise(cellCoord);
    case 'blue-noise':
      return blueNoise(cellCoord);
    case 'gradient-noise':
      return gradientNoise(cellCoord);
    default:
      throw new Error(`Unknown dither pattern: ${String(pattern)}`);
  }
}
