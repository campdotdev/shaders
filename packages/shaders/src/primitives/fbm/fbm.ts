import { abs, add, float, max, mul, pow, sqrt } from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import { simplexNoise } from '../noise/noise.js';

export type FractalFold = 'none' | 'smooth' | 'sharp';

const MAX_OCTAVES = 12;

export interface FractalNoiseOptions {
  octaves?: number;
  lacunarity?: number;
  gain?: number | TSLNode;
  fold?: FractalFold;
}

function foldOctave(n: ShaderNodeObject<Node>, fold: FractalFold): ShaderNodeObject<Node> {
  if (fold === 'smooth') {
    const magnitude = abs(n);

    return magnitude.mul(magnitude);
  }
  if (fold === 'sharp') {
    return sqrt(abs(n));
  }

  return n;
}

export function fractalNoise(p: TSLNode, opts: FractalNoiseOptions = {}): ShaderNodeObject<Node> {
  const octaves = opts.octaves ?? 4;
  const lacunarity = opts.lacunarity ?? 2;
  const gain = opts.gain ?? 0.5;
  const fold = opts.fold ?? 'none';

  if (!Number.isInteger(octaves) || octaves < 1 || octaves > MAX_OCTAVES) {
    throw new Error(
      `fractalNoise: octaves must be an integer between 1 and ${MAX_OCTAVES}, got ${String(octaves)}.`,
    );
  }

  if (typeof gain === 'number' && (!Number.isFinite(gain) || gain < 0)) {
    throw new Error(`fractalNoise: gain must be a finite number >= 0, got ${String(gain)}.`);
  }

  if (typeof gain !== 'number') {
    let sum = foldOctave(simplexNoise(p), fold);
    let total: ShaderNodeObject<Node> = float(1);
    let frequency = 1;

    const safeGain = max(gain, 0);

    for (let i = 1; i < octaves; i += 1) {
      frequency *= lacunarity;
      const amplitude = pow(safeGain, i);

      total = total.add(amplitude);

      const pAtFreq = add(mul(p, frequency), i * 100);

      sum = sum.add(foldOctave(simplexNoise(pAtFreq), fold).mul(amplitude));
    }

    return sum.div(total);
  }

  let sum: ShaderNodeObject<Node> = foldOctave(simplexNoise(p), fold);
  let amplitude = 1;
  let frequency = 1;
  let total = amplitude;

  for (let i = 1; i < octaves; i += 1) {
    frequency *= lacunarity;
    amplitude *= gain;
    total += amplitude;
    const pAtFreq = add(mul(p, frequency), i * 100);
    const layer = foldOctave(simplexNoise(pAtFreq), fold).mul(amplitude);

    sum = sum.add(layer);
  }

  return sum.div(total);
}
