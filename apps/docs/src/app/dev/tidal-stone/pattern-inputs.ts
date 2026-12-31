import { useMemo } from 'react';

import { fractalNoise, useAnimatableUniform } from '@camp-dev/shaders';
import { vec3 } from 'three/tsl';

import type { Position } from '../../../../../../packages/shaders/src/primitives/pattern/pattern';
import { fieldPoint } from '../../../../../../packages/shaders/src/primitives/pattern/sample';
import { ridges } from '../../../../../../packages/shaders/src/primitives/ridges/ridges';
import { usePatternTime } from '../use-pattern-time';
import { tidalDefaults } from './settings';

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
  speed?: number;
}

export function useStone(pattern: StonePattern, options: StoneOptions) {
  const { scale, waviness, detail = tidalDefaults.detail, speed = 0 } = options;
  const phase = usePatternTime(options, speed);
  const span = useAnimatableUniform(scale);
  const warp = useAnimatableUniform(waviness);
  const gain = useAnimatableUniform(detail);

  return useMemo(
    () => (position: Position) => {
      const point = fieldPoint(position, span);

      if (pattern === 'noise') {
        return fractalNoise(vec3(point, 10.5), { fold: 'sharp', octaves: 5, gain });
      }

      return ridges(phase, warp)(point);
    },
    [gain, pattern, phase, span, warp],
  );
}
