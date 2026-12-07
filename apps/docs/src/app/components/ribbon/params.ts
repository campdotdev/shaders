import type { RibbonMode, RibbonTuning } from '@camp-dev/shaders';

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
  intro: boolean;
  /** TEMPORARY (build-phase tuning only). Removed at the defaults gate. */
  tuning: Required<RibbonTuning>;
  /**
   * TEMPORARY: how many times the Replay button was pressed. The scene
   * keys the Ribbon on it, so each press mounts a new Ribbon and its intro
   * plays again. Removed at the defaults gate.
   */
  introReplay: number;
  /**
   * TEMPORARY: the props of the Bloom the scene stacks above the Ribbon in
   * glow mode. The defaults gate picks Bloom's default threshold here, then
   * the demo mounts a plain `<Bloom />`.
   */
  bloom: { threshold: number; radius: number; strength: number };
}

// The poster the demo shows before the scene's first frame.
export const POSTER_SRC = '/posters/ribbon.jpg';

// First guesses, to be set by eye at the defaults gate. Keep in sync with
// the Ribbon defaults.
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
  // Off by default in the package. On here, so the demo answers the cursor.
  hoverPulse: true,
  intro: true,
  // TEMPORARY: the feel constants' starting values, copied from
  // RIBBON_TUNING_DEFAULTS in the package's components/ribbon/tuning.ts and
  // DEFAULT_SAMPLE_COUNT beside it. The package root can't be imported here
  // for values, because this file also loads on the server (the SSR gotcha
  // in docs/agents/docs-site.md).
  tuning: {
    swayRatio2: 1.83,
    swayRatio3: 2.9,
    swayShare2: 0.27,
    swayShare3: 0.13,
    depthSway: 0.35,
    spacingShift: 0.012,
    wobbleSize: 0.006,
    wobbleRate: 3.3,
    brightnessSpread: 0.4,
    strandEnergy: 0.3,
    exposure: 1.2,
    peak: 2.5,
    nearWiden: 0.6,
    nearBrighten: 0.6,
    deepShade: 0.6,
    stripeSoftness: 0.6,
    inkDensity: 4,
    pulseSpeed: 0.5,
    pulseTail: 1.5,
    pulseLife: 2.5,
    pulseGain: 4,
    pulseStagger: 0.15,
    pulseReach: 24,
    pulseScatter: 0.08,
    pulseUnevenness: 0.7,
    introSeconds: 1.5,
    introStagger: 0.3,
    introSoftness: 0.4,
    introHeadGain: 4,
    introHeadLength: 0.15,
    sampleCount: 361,
  },
  introReplay: 0,
  // TEMPORARY: Bloom's current defaults, from the package's
  // components/bloom/bloom.tsx.
  bloom: { threshold: 0.3, radius: 0.5, strength: 0.7 },
};
