import { palette } from '@/lib/palette';

import type { DotFieldProps } from '../pattern-sources';
import { ridgePattern as ridges } from './pattern';

export const ridgeDefaults = { scale: 1.25, waviness: 0.65, valley: 0.5, peak: 9 };
const colors = [
  palette.violet[0],
  palette.violet[1],
  palette.magenta[3],
  palette.red[6],
  palette.orange[8],
  palette.amber[10],
] as const;

export function ridgeScene({ scale, waviness, valley, peak }: typeof ridgeDefaults, speed = 2) {
  const folds = ridges({ scale, waviness, speed });

  return {
    color: folds.palette(colors),
    dots: {
      color: palette.amber[11],
      spacing: 11,
      size: folds.remap(valley, peak),
    } satisfies DotFieldProps,
  };
}
