import { useMemo } from 'react';

import { LinearGradient, useAnimatableUniform, useStaticSceneHint } from '@camp-dev/shaders';

import { INITIAL as dotDefaults } from '@/app/components/dot-field/params';
import { paletteOklch } from '@/lib/palette';

import { DotFieldShader } from '../../../../../../packages/shaders/src/components/dot-field/shader';
import type {
  Pattern,
  PatternValue,
  Sampler,
} from '../../../../../../packages/shaders/src/primitives/pattern/pattern';
import { sampleMineralVeins } from '../aurora-ridges/mineral-veins';
import { initialTuning as veins } from '../aurora-ridges/vein-settings';
import { Fill } from '../pattern-fill';
import { useWaveBand } from '../use-wave';
import { type StoneOutput, type StonePattern, useStone } from './pattern-inputs';
import { closedWidth, mineral, type tidalDefaults, tideSpeed, waveFrequency } from './settings';

const background = [{ color: paletteOklch.sky[0] }];

function tidalStone(field: Sampler, wave: Pattern | null, opening: PatternValue) {
  return sampleMineralVeins(field, {
    ...veins,
    width: wave?.remap(closedWidth, opening) ?? closedWidth,
  });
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
  const wave = useWaveBand(
    {
      speed: view === 'stone' ? 0 : tideSpeed(speed),
      amplitude: tuning.amplitude,
      frequency: waveFrequency,
    },
    width,
  );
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
