export interface RibbonParams {
  strandCount: number;
  strandWidth: number;
}

// Keep in sync with the Ribbon defaults.
export const INITIAL: RibbonParams = {
  strandCount: 64,
  strandWidth: 3,
};
