import type { BandPath } from '../paths';
import type { glowDefaults } from '../settings';
import type { BandStyle } from '../wave-bands';

export function edgeGlow(options: typeof glowDefaults) {
  return { kind: 'edgeGlow', options } as const;
}

export type EdgeGlow = ReturnType<typeof edgeGlow>;

export interface LinesProps extends Partial<BandStyle> {
  layers: BandStyle['layers'];
  path: BandPath;
  edge?: EdgeGlow;
}
