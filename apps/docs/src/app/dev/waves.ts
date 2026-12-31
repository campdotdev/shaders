import type {
  WaveColor,
  WaveOptions,
  WaveWidth,
} from '../../../../../packages/shaders/src/primitives/pattern/inputs';

export type { WaveColor, WaveOptions, WaveWidth };

export interface StaggeredWave {
  options: WaveOptions;
  kind: 'waves';
  breathing: number;
  stagger: number;
}

export function waves(options: WaveOptions) {
  return {
    stagger(shift: number, { breathing = 0 } = {}): StaggeredWave {
      return { kind: 'waves', options, stagger: shift, breathing };
    },
    below() {
      return {
        palette(colors: WaveColor['colors']): WaveColor {
          return { wave: options, colors };
        },
      };
    },
    band(pixels: number) {
      return {
        remap(min: number, max: number): WaveWidth {
          return { wave: options, pixels, min, max };
        },
      };
    },
  };
}
