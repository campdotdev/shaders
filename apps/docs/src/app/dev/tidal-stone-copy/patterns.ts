import type { Tuning } from '../aurora-ridges/vein-settings';
import type { WaveWidth } from '../waves';

export function ridges(options: { scale: number; waviness: number }) {
  return { kind: 'ridges', options } as const;
}

export interface Surface {
  field: ReturnType<typeof ridges>;
  options: Tuning<number, WaveWidth>;
  colors: readonly [string, string, ...string[]];
}

export function mineralVeins(field: Surface['field'], options: Surface['options']) {
  return {
    palette(colors: Surface['colors']): Surface {
      return { field, options, colors };
    },
  };
}
