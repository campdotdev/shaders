import { useMemo } from 'react';

import { useAnimatableUniform } from '@camp-dev/shaders';

import { bandRadius } from '../../../../../packages/shaders/src/primitives/pattern/sample';
import { waves } from '../../../../../packages/shaders/src/primitives/wave-curve/wave-curve';
import { usePatternTime } from './use-pattern-time';
import type { WaveOptions } from './waves';

export function useWave(wave: WaveOptions) {
  const time = usePatternTime(wave, wave.speed);
  const amplitude = useAnimatableUniform(wave.amplitude);
  const frequency = useAnimatableUniform(wave.frequency);

  return useMemo(() => waves({ time, amplitude, frequency }), [amplitude, frequency, time]);
}

export function useWaveBand(wave: WaveOptions, width: number) {
  const tide = useWave(wave);
  const pixels = useAnimatableUniform(width);

  return useMemo(() => tide.band(bandRadius(pixels)), [pixels, tide]);
}
