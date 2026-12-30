interface WaveOptions {
  frequency: number;
  amplitude: number;
  speed: number;
}

export interface StaggeredWave {
  wave: WaveOptions;
  stagger: number;
}

export interface WaveWidth {
  wave: WaveOptions;
  pixels: number;
  min: number;
  max: number;
}

export function waves(options: WaveOptions) {
  return {
    stagger(shift: number): StaggeredWave {
      return { wave: options, stagger: shift };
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
