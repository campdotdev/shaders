import type { Tuning } from '../aurora-ridges/vein-settings';

interface WaveOptions {
  frequency: number;
  amplitude: number;
  speed: number;
}

interface WaveWidth {
  wave: WaveOptions;
  pixels: number;
  min: number;
  max: number;
}

export function waves(options: WaveOptions) {
  return {
    band(pixels: number) {
      return {
        remap(min: number, max: number): WaveWidth {
          return { wave: options, pixels, min, max };
        },
      };
    },
  };
}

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
