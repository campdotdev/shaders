export interface RidgeField {
  kind: 'ridges';
  options: { scale: number; waviness: number; speed?: number };
}

export interface RidgeColor {
  ridges: RidgeField;
  colors: readonly [string, string, ...string[]];
}

export interface RidgeSize {
  ridges: RidgeField;
  min: number;
  max: number;
}

export interface WaveOptions {
  frequency: number;
  amplitude: number;
  speed: number;
}

export interface WaveWidth {
  wave: WaveOptions;
  pixels: number;
  min: number;
  max: number;
}

export interface WaveColor {
  wave: WaveOptions;
  colors: readonly [string, string, ...string[]];
}
