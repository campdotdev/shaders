import { useMemo } from 'react';

import { LinearGradient, useAnimatableUniform, useStaticSceneHint } from '@camp-dev/shaders';

import { INITIAL as dotDefaults } from '@/app/components/dot-field/params';
import { palette, paletteOklch } from '@/lib/palette';

import { DotFieldShader } from '../../../../../../packages/shaders/src/components/dot-field/shader';
import type {
  Pattern,
  PatternValue,
  Sampler,
} from '../../../../../../packages/shaders/src/primitives/pattern/pattern';
import { mineralVeins, initialTuning as veins } from '../aurora-ridges/mineral-veins';
import { Fill } from '../pattern-fill';
import {
  type StoneOutput,
  type StonePattern,
  type tidalDefaults,
  useStone,
  useWave,
} from './pattern-inputs';

const { sky, teal } = palette;
const background = [{ color: paletteOklch.sky[0] }];
const mineral = [sky[0], teal[3], teal[5], teal[9], teal[11]] as const;

function tidalStone(field: Sampler, wave: Pattern | null, opening: PatternValue) {
  const closed = 0.001;

  return mineralVeins(field, { ...veins, width: wave?.remap(closed, opening) ?? closed });
}

interface PrimitiveStackProps {
  view: 'together' | 'stone' | 'wave';
  speed: number;
  width: number;
  pattern: StonePattern;
  output: StoneOutput;
  tuning: typeof tidalDefaults;
}

export function PrimitiveStack({
  view,
  speed,
  width,
  pattern,
  output,
  tuning,
}: PrimitiveStackProps) {
  const field = useStone(pattern, tuning);
  const wave = useWave(view === 'stone' ? 0 : speed, width, tuning.amplitude);
  const opening = useAnimatableUniform(tuning.opening);
  const smallest = useAnimatableUniform(tuning.minDiameter);
  const largest = useAnimatableUniform(tuning.spacing - 1);
  const sample = useMemo(() => {
    const surface =
      view === 'wave' ? wave : tidalStone(field, view === 'stone' ? null : wave, opening);

    if (output === 'dots') return surface.remap(smallest, largest);

    return surface.palette(view === 'wave' ? ['#000000', '#ffffff'] : mineral);
  }, [field, largest, opening, output, smallest, view, wave]);

  useStaticSceneHint(speed === 0 || view === 'stone');

  if (output === 'fill') return <Fill color={sample} />;

  return (
    <>
      <LinearGradient speed={0} stops={background} />
      <DotFieldShader
        {...dotDefaults}
        amplitude={0}
        color={paletteOklch.teal[11]}
        dotSize={sample}
        spacing={tuning.spacing}
        speed={0}
      />
    </>
  );
}
