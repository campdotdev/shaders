export interface HeatShimmerParams {
  strength: number;
  scale: number;
  speed: number;
  band: boolean;
  bandPosition: number;
  bandHeight: number;
  bandFeather: number;
}

export const INITIAL: HeatShimmerParams = {
  strength: 0.5,
  scale: 12,
  speed: 1,
  band: false,
  bandPosition: 0.5,
  bandHeight: 0.3,
  bandFeather: 0.5,
};
