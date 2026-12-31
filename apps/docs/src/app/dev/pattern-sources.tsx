import { useMemo } from 'react';

import {
  type DotFieldProps as BaseProps,
  DotField as RegularDots,
  useAnimatableUniform,
  useStaticSceneHint,
} from '@camp-dev/shaders';

import { INITIAL } from '@/app/components/dot-field/params';

import { DotFieldShader } from '../../../../../packages/shaders/src/components/dot-field/shader';
import { type Pattern } from '../../../../../packages/shaders/src/primitives/pattern/pattern';
import { ridgeMask } from '../../../../../packages/shaders/src/primitives/pattern/sample';
import { FoldDots } from './halftone-fabric/dots';
import { LightingFill } from './illuminated-fabric/candidate';
import type { FoldColor, FoldSize, Illuminated } from './illuminated-fabric/patterns';
import { Fill as PatternFill } from './pattern-fill';
import type { RidgeColor, RidgeField, RidgeSize } from './ridges/pattern';
import { MineralFill } from './tidal-stone-copy/candidate';
import type { Surface } from './tidal-stone-copy/patterns';
import { useStone } from './tidal-stone/pattern-inputs';
import { useWave, useWaveBand } from './use-wave';
import type { WaveColor, WaveWidth } from './waves';

function useRidges(field: RidgeField) {
  const sample = useStone(field.kind, field.options);

  return useMemo(() => ridgeMask(sample), [sample]);
}

function RidgeFill({ ridges, colors }: RidgeColor) {
  const pattern = useRidges(ridges);
  const sample = useMemo(() => pattern.palette(colors), [colors, pattern]);

  useStaticSceneHint((ridges.options.speed ?? 0) === 0);

  return <PatternFill color={sample} />;
}

function WaveFill({ wave, colors }: WaveColor) {
  const tide = useWave(wave);
  const sample = useMemo(() => tide.below().palette(colors), [colors, tide]);

  useStaticSceneHint(wave.speed === 0);

  return <PatternFill color={sample} />;
}

export function Fill({ color }: { color: Surface | WaveColor | RidgeColor | Illuminated }) {
  if ('light' in color) return <LightingFill color={color} />;
  if ('field' in color) return <MineralFill color={color} />;

  return 'ridges' in color ? <RidgeFill {...color} /> : <WaveFill {...color} />;
}

type MarkProps = Omit<BaseProps, 'dotSize'>;

export type DotFieldProps = Omit<MarkProps, 'color'> &
  (
    | { size?: never; dotSize?: BaseProps['dotSize']; color?: string | FoldColor }
    | { size: WaveWidth | RidgeSize; dotSize?: never; color?: string }
    | {
        size: FoldSize | NonNullable<BaseProps['dotSize']>;
        dotSize?: never;
        color?: string | FoldColor;
      }
  );

function PatternDots({
  pattern,
  size,
  ...props
}: MarkProps & { pattern: Pattern; size: WaveWidth | RidgeSize }) {
  const min = useAnimatableUniform(size.min);
  const max = useAnimatableUniform(size.max);
  const diameter = useMemo(() => pattern.remap(min, max), [pattern, max, min]);
  const speed = 'wave' in size ? size.wave.speed : (size.ridges.options.speed ?? 0);

  useStaticSceneHint(speed === 0 && (props.speed ?? 0) === 0);

  return <DotFieldShader {...INITIAL} amplitude={0} speed={0} {...props} dotSize={diameter} />;
}

function WaveDots(props: MarkProps & { size: WaveWidth }) {
  const band = useWaveBand(props.size.wave, props.size.pixels);

  return <PatternDots {...props} pattern={band} />;
}

function RidgeDots(props: MarkProps & { size: RidgeSize }) {
  const pattern = useRidges(props.size.ridges);

  return <PatternDots {...props} pattern={pattern} />;
}

export function DotField({ size, dotSize, color, ...props }: DotFieldProps) {
  if (typeof size === 'object') {
    if ('folds' in size)
      return <FoldDots {...props} color={color} field={size.folds} size={size} />;

    const literal = typeof color === 'string' ? color : INITIAL.color;

    if ('wave' in size) return <WaveDots {...props} color={literal} size={size} />;
    if ('ridges' in size) return <RidgeDots {...props} color={literal} size={size} />;
  }

  if (typeof color === 'object') {
    return <FoldDots {...props} color={color} field={color.folds} size={size ?? dotSize} />;
  }

  return <RegularDots {...props} color={color} dotSize={size ?? dotSize} />;
}
