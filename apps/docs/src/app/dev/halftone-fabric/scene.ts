import { palette } from '@/lib/palette';

import { folds } from '../illuminated-fabric/patterns';

export const inks = {
  Lagoon: [palette.violet[1], palette.blue[5], palette.blue[7], palette.cyan[10], palette.lime[11]],
  Ember: [
    palette.violet[1],
    palette.magenta[6],
    palette.red[9],
    palette.amber[10],
    palette.orange[11],
  ],
  Iris: [
    palette.blue[2],
    palette.violet[6],
    palette.magenta[9],
    palette.magenta[10],
    palette.violet[11],
  ],
} as const;

export const defaults = { density: 2.8, bias: 0.42, billow: 1, spacing: 7 };
export const views = [
  ['both', 'Together'],
  ['size', 'Size only'],
  ['color', 'Color only'],
] as const;

export type View = (typeof views)[number][0];
export type Ink = (typeof inks)[keyof typeof inks];

export function halftone(
  { density, bias, billow, spacing }: typeof defaults,
  view: View,
  ink: Ink,
  speed = 2,
) {
  const fabric = folds({ density, bias, billow, speed });

  return {
    color: view === 'size' ? ink[4] : fabric.palette(ink),
    spacing,
    size: view === 'color' ? spacing * 0.75 : fabric.remap(0, spacing),
  };
}
