import type { StaggeredWave } from '../../waves';
import type { glowDefaults } from '../settings';
import type { BandStyle } from '../wave-bands';

export function edgeGlow(options: typeof glowDefaults) {
  return { kind: 'edgeGlow', options } as const;
}

export interface LinesProps extends BandStyle {
  path: StaggeredWave;
  edge?: ReturnType<typeof edgeGlow>;
}
