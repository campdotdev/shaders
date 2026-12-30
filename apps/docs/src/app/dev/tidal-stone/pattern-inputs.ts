import { useMemo } from 'react';

import { fractalNoise, useAnimatableSpeed, useAnimatableUniform } from '@camp-dev/shaders';
import { float, screenSize, uniform, vec2, vec3 } from 'three/tsl';

import type { Position } from '../../../../../../packages/shaders/src/primitives/pattern/pattern';
import { ridges } from '../../../../../../packages/shaders/src/primitives/ridges/ridges';
import { waves } from '../../../../../../packages/shaders/src/primitives/wave-curve/wave-curve';
import { tidalDefaults, waveFrequency } from './settings';

export const stonePatterns = [
  ['ridges', 'Ridges'],
  ['noise', 'Fractal Noise'],
] as const;

export const outputs = [
  ['fill', 'Fill'],
  ['dots', 'Dot Field'],
] as const;

export type StoneOutput = (typeof outputs)[number][0];
export type StonePattern = (typeof stonePatterns)[number][0];

interface StoneOptions {
  scale: number;
  waviness: number;
  detail?: number;
}

export function useStone(
  pattern: StonePattern,
  { scale, waviness, detail = tidalDefaults.detail }: StoneOptions,
) {
  const span = useAnimatableUniform(scale);
  const warp = useAnimatableUniform(waviness);
  const gain = useAnimatableUniform(detail);

  return useMemo(
    () => (position: Position) => {
      const point = position
        .sub(0.5)
        .mul(screenSize.div(screenSize.y))
        .mul(span)
        .add(vec2(6.5, 5.5));

      if (pattern === 'noise') {
        return fractalNoise(vec3(point, 10.5), { fold: 'sharp', octaves: 5, gain });
      }

      return ridges(float(0), warp)(point);
    },
    [gain, pattern, span, warp],
  );
}

export function useWave(
  speed: number,
  width: number,
  amplitude: number,
  frequency = waveFrequency,
) {
  const time = useAnimatableSpeed(speed);
  const pixels = useAnimatableUniform(width);
  const height = useAnimatableUniform(amplitude);
  const cycles = useAnimatableUniform(frequency);

  return useMemo(() => {
    const pixelRatio = uniform(1).onRenderUpdate(({ renderer }) => renderer?.getPixelRatio() ?? 1);
    const radius = pixels.mul(0.5).mul(pixelRatio).div(screenSize.y);

    return waves({ time: time.mul(0.075), frequency: cycles, amplitude: height }).band(radius);
  }, [cycles, height, pixels, time]);
}
