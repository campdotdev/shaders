import type { Tuning } from '../aurora-ridges/vein-settings';
import type { RidgeField } from '../ridges/pattern';
import type { WaveWidth } from '../waves';

export interface Surface {
  field: RidgeField;
  options: Tuning<number, WaveWidth>;
  colors: readonly [string, string, ...string[]];
}

export function mineralVeins({ kind, options: settings }: RidgeField, options: Surface['options']) {
  return {
    palette(colors: Surface['colors']): Surface {
      return { field: { kind, options: settings }, options, colors };
    },
  };
}
