import type { FractalNoiseStyle } from './shader.js';

export const STYLE_DIAL_DEFAULTS: Record<FractalNoiseStyle, { contrast: number; balance: number }> =
  {
    clouds: { contrast: 1.75, balance: 0.52 },
    smoke: { contrast: 1.75, balance: 0.52 },
    veins: { contrast: 1, balance: 0.8 },
  };
