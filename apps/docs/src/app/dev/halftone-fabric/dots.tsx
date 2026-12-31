import { useMemo } from 'react';

import { type DotFieldProps, useAnimatableUniform, useStaticSceneHint } from '@camp-dev/shaders';
import { screenSize } from 'three/tsl';

import { INITIAL } from '@/app/components/dot-field/params';

import { DotFieldShader } from '../../../../../../packages/shaders/src/components/dot-field/shader';
import {
  normalizedPattern,
  type Pattern,
  type Position,
  type Sampler,
} from '../../../../../../packages/shaders/src/primitives/pattern/pattern';
import { foldAt } from '../illuminated-fabric/folds';
import {
  type FoldColor,
  foldDefaults,
  type FoldField,
  type FoldSize,
} from '../illuminated-fabric/patterns';
import { usePatternTime } from '../use-pattern-time';

function useFolds(options: FoldField['options']) {
  const time = usePatternTime(options, options.speed ?? 2);
  const density = useAnimatableUniform(options.density ?? foldDefaults.density);
  const bias = useAnimatableUniform(options.bias ?? foldDefaults.bias);
  const fullness = useAnimatableUniform(options.billow ?? foldDefaults.billow);

  useStaticSceneHint(options.speed === 0);

  return useMemo(() => {
    const samples = new WeakMap<Position, Position>();

    return normalizedPattern((point) => {
      const cached = samples.get(point);

      if (cached) return cached;
      const x = point.x.sub(0.5).mul(screenSize.x.div(screenSize.y));
      const y = point.y.sub(0.5);
      const { depth } = foldAt(x, y, time.mul(0.165), bias, density, fullness);
      const value = depth.oneMinus().clamp(0, 1).toVar();

      samples.set(point, value);

      return value;
    });
  }, [time, density, bias, fullness]);
}

type MarkProps = Omit<DotFieldProps, 'color' | 'dotSize'>;
type Props = MarkProps & {
  field: FoldField;
  size: FoldSize | DotFieldProps['dotSize'];
  color?: FoldColor | string;
};

function useDiameter(pattern: Pattern, size: Props['size']) {
  const mapped = typeof size === 'object' && 'folds' in size;
  const min = useAnimatableUniform(mapped ? size.min : 0);
  const max = useAnimatableUniform(mapped ? size.max : 0);
  const diameter = useMemo(() => pattern.remap(min, max), [pattern, min, max]);

  return mapped ? diameter : (size ?? INITIAL.dotSize);
}

type InkProps = MarkProps & {
  dotSize: Sampler | NonNullable<DotFieldProps['dotSize']>;
  color: FoldColor | string;
};

function InkDots({ pattern, color, ...props }: InkProps & { pattern: Pattern }) {
  const colors = typeof color === 'string' ? color : color.colors;
  const ink = useMemo(
    () => (typeof colors === 'string' ? colors : pattern.palette(colors)),
    [pattern, colors],
  );

  return <DotFieldShader {...INITIAL} amplitude={0} speed={0} {...props} color={ink} />;
}

function SeparateInk({ color, ...props }: InkProps & { color: FoldColor }) {
  const pattern = useFolds(color.folds.options);

  return <InkDots {...props} color={color} pattern={pattern} />;
}

export function FoldDots({ field, size, color = INITIAL.color, ...props }: Props) {
  const pattern = useFolds(field.options);
  const dotSize = useDiameter(pattern, size);

  useStaticSceneHint((props.speed ?? 0) === 0);

  if (typeof color === 'object' && color.folds !== field) {
    return <SeparateInk {...props} color={color} dotSize={dotSize} />;
  }

  return <InkDots {...props} color={color} dotSize={dotSize} pattern={pattern} />;
}
