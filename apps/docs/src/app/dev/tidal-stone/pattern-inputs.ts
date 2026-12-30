import { useMemo } from 'react';

import { fractalNoise, useAnimatableSpeed, useAnimatableUniform } from '@camp-dev/shaders';
import { float, screenSize, uniform, vec2, vec3 } from 'three/tsl';

import type { Position } from '../../../../../../packages/shaders/src/primitives/pattern/pattern';
import { ridges } from '../../../../../../packages/shaders/src/primitives/ridges/ridges';
import { waves } from '../../../../../../packages/shaders/src/primitives/wave-curve/wave-curve';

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

export const tidalDefaults = {
  scale: 1.25,
  waviness: 0.65,
  detail: 0.42,
  amplitude: 0.5,
  opening: 0.025,
  spacing: 6,
  minDiameter: 0.4,
};

export function useStone(pattern: StonePattern, { scale, waviness, detail }: typeof tidalDefaults) {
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

export function useWave(speed: number, width: number, amplitude: number) {
  const time = useAnimatableSpeed(speed);
  const pixels = useAnimatableUniform(width);
  const height = useAnimatableUniform(amplitude);

  return useMemo(() => {
    const pixelRatio = uniform(1).onRenderUpdate(({ renderer }) => renderer?.getPixelRatio() ?? 1);
    const radius = pixels.mul(0.5).mul(pixelRatio).div(screenSize.y);

    return waves({ time: time.mul(0.075), frequency: 0.85, amplitude: height }).band(radius);
  }, [height, pixels, time]);
}
