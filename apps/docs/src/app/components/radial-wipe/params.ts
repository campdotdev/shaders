export interface RadialWipeParams {
  progress: number;
  center: [number, number];
  feather: number;
}

export const INITIAL: RadialWipeParams = {
  progress: 0.5,
  center: [0.5, 1],
  feather: 0.15,
};
