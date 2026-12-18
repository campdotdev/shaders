export interface BloomParams {
  strength: number;
  radius: number;
  threshold: number;
}

export const INITIAL: BloomParams = {
  strength: 0.7,
  radius: 0.5,
  threshold: 0.3,
};
