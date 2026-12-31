import type { StaggeredWave } from '../waves';

interface NoiseOptions {
  height: number;
  detail: number;
  drift: number;
  frequency?: number;
  speed?: number;
}

interface StaggeredNoise {
  options: Required<NoiseOptions>;
  kind: 'noisePath';
  stagger: number;
}

export type BandPath = StaggeredWave | StaggeredNoise;

export function noisePath({ height, detail, drift, frequency = 1, speed = 0.5 }: NoiseOptions) {
  const options = { height, detail, drift, frequency, speed };

  return {
    stagger(shift: number): StaggeredNoise {
      return { kind: 'noisePath', options, stagger: shift };
    },
  };
}

export function pausedPath(path: BandPath) {
  const paused = structuredClone(path);

  paused.options.speed = 0;

  return paused;
}
