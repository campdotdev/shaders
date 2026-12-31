import { paletteOklch as palette } from '@/lib/palette';

import { edgeGlow } from '../gallery/patterns';
import { preset } from '../gallery/scene';
import { glowDefaults } from '../settings';

export const views = [
  ['original', 'Built-in'],
  ['cells', 'Voronoi'],
  ['lines', 'Lines'],
  ['together', 'Together'],
] as const;

export type EdgeView = (typeof views)[number][0];

export const initial = { ...glowDefaults, scale: 5 };

const { bands } = preset('Glacier');
const stops = [palette.violet[5], palette.blue[3], palette.sky[5], palette.blue[2]].map(
  (color) => ({ color }),
);

export function edgeScene(view: EdgeView, { scale, ...options }: typeof initial) {
  const edge = edgeGlow(options);
  const cells = { stops, scale, shading: 0.12, borderWidth: 0, speed: 0.35 };

  return {
    cells: view === 'lines' ? undefined : { ...cells, ...(view === 'original' ? {} : { edge }) },
    bands: view === 'lines' || view === 'together' ? { ...bands, edge } : undefined,
  };
}
