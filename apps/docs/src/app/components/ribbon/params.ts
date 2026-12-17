import type { RibbonMode } from '@camp-dev/shaders';

export interface RibbonParams {
  strandCount: number;
  strandWidth: number;
  colors: [string, string];
  stripeCount: number;
  stripeDrift: number;
  mode: RibbonMode;
  width: number;
  swing: number;
  wavelength: number;
  angle: number;
  twist: number;
  curl: number;
  speed: number;
  twistRoll: number;
  depthContrast: number;
  hoverPulse: boolean;
  pressPulse: boolean;
  intro: boolean;
}

// The poster the demo shows before the scene's first frame.
export const POSTER_SRC = '/posters/ribbon.jpg';

// Set by eye at the defaults gate (SHA-337). Keep in sync with the Ribbon
// defaults.
export const INITIAL: RibbonParams = {
  strandCount: 64,
  strandWidth: 3,
  colors: ['oklch(0.62 0.24 295)', 'oklch(0.68 0.19 250)'],
  stripeCount: 2,
  stripeDrift: 1,
  mode: 'glow',
  width: 0.25,
  swing: 0.15,
  wavelength: 1.6,
  angle: 12,
  twist: 0.8,
  curl: 0.3,
  speed: 1,
  twistRoll: 0.12,
  depthContrast: 0.7,
  // The demo enables both interactions. The package leaves both off.
  hoverPulse: true,
  pressPulse: true,
  intro: true,
};
