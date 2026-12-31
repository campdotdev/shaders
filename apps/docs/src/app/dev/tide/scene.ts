import { palette } from '@/lib/palette';

import type { DotFieldProps } from '../pattern-sources';
import { waves } from '../waves';

export const initial = { frequency: 1, amplitude: 0.2, pixels: 180, diameter: 8 };
const layers = [{ colors: [palette.white] }];
const colors = [palette.blue[1], palette.blue[6]] as const;

export function sharedTide(
  { frequency, amplitude, pixels, diameter }: typeof initial,
  speed = 0.5,
) {
  const tide = waves({ frequency, amplitude, speed });

  return {
    color: tide.below().palette(colors),
    lines: { path: tide.stagger(0), width: 0.01, layers },
    dots: {
      color: palette.cyan[11],
      spacing: 11,
      size: tide.band(pixels).remap(1, diameter),
    } satisfies DotFieldProps,
  };
}
