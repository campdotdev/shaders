import { useMemo } from 'react';

import { useAnimatableUniform, useStaticSceneHint } from '@camp-dev/shaders';

import { sampleMineralVeins } from '../aurora-ridges/mineral-veins';
import { Fill as PatternFill } from '../pattern-fill';
import { useStone } from '../tidal-stone/pattern-inputs';
import { useWaveBand } from '../use-wave';
import type { Surface } from './patterns';

export function MineralFill({ color }: { color: Surface }) {
  const { field, options, colors } = color;
  const { level, frequency, strength, width } = options;
  const { wave, pixels, min, max } = width;
  const stone = useStone(field.kind, field.options);
  const tide = useWaveBand(wave, pixels);
  const opening = useAnimatableUniform(max);
  const sample = useMemo(
    () =>
      sampleMineralVeins(stone, {
        level,
        frequency,
        strength,
        width: tide.remap(min, opening),
      }).palette(colors),
    [colors, frequency, level, min, opening, stone, strength, tide],
  );

  useStaticSceneHint(wave.speed === 0 && (field.options.speed ?? 0) === 0);

  return <PatternFill color={sample} />;
}
