import { clamp, cos, float, type ShaderNodeObject, sin, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

type TSLValue = ShaderNodeObject<Node>;

export interface RibbonPathOptions {
  length: TSLNode | number;
  width: TSLNode | number;
  swing: TSLNode | number;
  wavelength: TSLNode | number;
  twist: TSLNode | number;
  twistPhase: TSLNode | number;
  curl: TSLNode | number;
}

export interface RibbonPathResult {
  position: TSLValue;
  nearSide: TSLValue;
}

const FULL_TURN = Math.PI * 2;
const HALF_TURN = Math.PI;

interface SpineWave {
  ratio: number;
  share: number;
  drift: number;
  phase: number;
}

const DEPTH_WAVES: SpineWave[] = [
  { ratio: 0.71, share: 0.65, drift: 0.8, phase: 2.2 },
  { ratio: 1.47, share: 0.35, drift: -1.1, phase: 5 },
];

const SWAY_RATIO_2 = 1.83;
const SWAY_RATIO_3 = 2.9;

const SWAY_SHARE_2 = 0.27;
const SWAY_SHARE_3 = 0.13;

const SWAY_WAVES: SpineWave[] = [
  { ratio: 1, share: 1 - SWAY_SHARE_2 - SWAY_SHARE_3, drift: 1, phase: 0 },
  { ratio: SWAY_RATIO_2, share: SWAY_SHARE_2, drift: -0.7, phase: 1.3 },
  { ratio: SWAY_RATIO_3, share: SWAY_SHARE_3, drift: 1.4, phase: 4.1 },
];

const DEPTH_SWAY = 0.35;

export const SPACING_SHIFT = 0.012;

export const WOBBLE_SIZE = 0.006;
const WOBBLE_RATE = 3.3;

export const CURL_LIFT = 0.5;

function sumWaves(
  waves: SpineWave[],
  distance: TSLValue,
  wavelength: TSLValue,
  time: TSLValue,
): TSLValue {
  const turns = distance.div(wavelength).mul(FULL_TURN);

  return waves
    .map((wave) =>
      sin(turns.mul(wave.ratio).add(wave.phase).add(time.mul(wave.drift))).mul(wave.share),
    )
    .reduce((sum, wave) => sum.add(wave));
}

export function ribbonPath(
  along: TSLNode | number,
  across: TSLNode | number,
  seed: TSLNode | number,
  time: TSLNode | number,
  options: RibbonPathOptions,
): RibbonPathResult {
  const now = float(time);
  const wavelength = float(options.wavelength);
  const swing = float(options.swing);
  const halfWidth = float(options.width).mul(0.5);
  const strandSeed = float(seed);

  const distance = float(along).sub(0.5).mul(options.length);

  const sway = sumWaves(SWAY_WAVES, distance, wavelength, now).mul(swing);
  const depthSway = sumWaves(DEPTH_WAVES, distance, wavelength, now).mul(swing).mul(DEPTH_SWAY);

  const shift = strandSeed.sub(0.5).mul(SPACING_SHIFT);
  const wobble = sin(
    distance
      .div(wavelength)
      .mul(WOBBLE_RATE)
      .mul(FULL_TURN)
      .add(strandSeed.mul(FULL_TURN))
      .add(now),
  ).mul(WOBBLE_SIZE);
  const edge = float(across).sub(0.5).add(shift).add(wobble).mul(2);

  const angle = distance.mul(options.twist).add(options.twistPhase).mul(HALF_TURN);
  const cosine = cos(angle);
  const sine = sin(angle);

  const lift = edge.mul(edge).mul(options.curl).mul(CURL_LIFT);

  const sideways = edge.mul(cosine).sub(lift.mul(sine));
  const depth = edge.mul(sine).add(lift.mul(cosine));

  const position = vec3(
    distance,
    sway.add(sideways.mul(halfWidth)),
    depthSway.add(depth.mul(halfWidth)),
  );

  const nearSide = clamp(depth, -1, 1);

  return { position, nearSide };
}
