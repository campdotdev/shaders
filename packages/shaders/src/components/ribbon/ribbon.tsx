'use client';

// Public face of the Ribbon: owns the props, their JSDoc, and their
// defaults, then delegates to RibbonShader (./shader.tsx), which draws a
// band of fine striped strands that waves and turns over on itself. The
// Ribbon draws only its strands, as light in glow mode and as ink in ink
// mode, so stack it above a dark Source or a light one in a <ShaderScene>.
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { type RibbonMode, RibbonShader } from './shader.js';
import type { RibbonTuning } from './tuning.js';

export type { RibbonMode } from './shader.js';
export type { RibbonTuning } from './tuning.js';

export interface RibbonProps {
  /**
   * How many strands the ribbon has, a whole number above 0. A change
   * rebuilds the strands' mesh. Defaults to 64.
   */
  strandCount?: number;
  /**
   * How thick one strand is, in CSS pixels, from edge to edge. Its bright
   * core is about 40% of that. Below 3 a strand keeps its width and dims
   * instead. Defaults to 3. Accepts a static value or an animation signal.
   */
  strandWidth?: AnimatableProp<number>;
  /**
   * The ribbon's two colors. Stripes of the first color, the second, and a
   * deep shade of the first repeat across the strands. Accepts hex,
   * `oklch()`, or `oklab()` strings. Defaults to a violet and an electric
   * blue.
   */
  colors?: readonly [string, string];
  /**
   * How many times the three stripes repeat across the ribbon's width. 0
   * draws every strand in the first color, and a part of a repeat is
   * allowed. Defaults to 2. Accepts a static value or an animation signal.
   */
  stripeCount?: AnimatableProp<number>;
  /**
   * How fast the stripes drift sideways across the strands. At 1 the three
   * stripes move by one repeat in about 12 seconds. 0 holds the stripes
   * still, and a negative drift sends them the other way. Defaults to 1.
   * Accepts a static value or an animation signal.
   */
  stripeDrift?: AnimatableProp<number>;
  /**
   * How the ribbon draws over what is beneath it. `'glow'` adds its colors
   * as light, for a dark Source or page, and its knots burn out to white.
   * `'ink'` lays its colors over what is beneath, for a light one, and its
   * knots fill in solid. A change rebuilds the material. Defaults to
   * `'glow'`.
   */
  mode?: RibbonMode;
  /**
   * How wide the ribbon is where it lies flat, from its first strand to its
   * last, in units of the canvas height. 0.25 is a quarter of the canvas
   * tall. Defaults to 0.25. Accepts a static value or an animation signal.
   */
  width?: AnimatableProp<number>;
  /**
   * How far the ribbon's center line strays to either side at most, in
   * units of the canvas height. 0 runs it straight. Defaults to 0.15.
   * Accepts a static value or an animation signal.
   */
  swing?: AnimatableProp<number>;
  /**
   * The length of the ribbon's longest wave, in units of the canvas height,
   * above 0. Shorter packs more bends into the canvas. Defaults to 1.6.
   * Accepts a static value or an animation signal.
   */
  wavelength?: AnimatableProp<number>;
  /**
   * How far the ribbon is turned on the canvas, in degrees,
   * counter-clockwise. 0 runs it level and 90 runs it upright. Defaults to
   * 12. Accepts a static value or an animation signal.
   */
  angle?: AnimatableProp<number>;
  /**
   * How many times the ribbon turns over per unit of its length, where a
   * unit is the canvas height. Each turn-over is half a turn and makes one
   * knot. 0 leaves the ribbon flat, and a negative twist turns it the other
   * way. Defaults to 0.8. Accepts a static value or an animation signal.
   */
  twist?: AnimatableProp<number>;
  /**
   * The bend across the ribbon's width, from 0 to 1. 0 is flat, and 1 is a
   * shallow trough whose edges rise a quarter of the ribbon's width.
   * Defaults to 0.3. Accepts a static value or an animation signal.
   */
  curl?: AnimatableProp<number>;
  /**
   * How fast the ribbon's waves drift and change shape. 0 holds them still,
   * and a negative speed runs them backward. Defaults to 1. Accepts a
   * static value or an animation signal.
   */
  speed?: AnimatableProp<number>;
  /**
   * How fast the twist rolls along the ribbon, in turn-overs per second,
   * which carries the knots with it. 0 holds the knots in place, and a
   * negative roll sends them the other way. Defaults to 0.12. Accepts a
   * static value or an animation signal.
   */
  twistRoll?: AnimatableProp<number>;
  /**
   * How different the near and far sides look, from 0 to 1. 0 draws every
   * strand alike, with no depth cue. Higher widens and brightens strands on
   * the near side and thins and dims strands on the far side, and at 1 the
   * farthest strand vanishes. Defaults to 0.7. Accepts a static value or an
   * animation signal.
   */
  depthContrast?: AnimatableProp<number>;
  /**
   * Whether a cursor that sweeps across the ribbon sends a pulse of light
   * along the strands it crossed. A stroke that code or a scrolling finger
   * draws counts as the cursor. With it off, the ribbon never reads the
   * cursor. Defaults to `false`.
   */
  hoverPulse?: boolean;
  /**
   * Whether the ribbon draws itself in when the scene first draws: each
   * strand grows along its length, from the ribbon's start to its end, over
   * about 1.5 seconds. It plays once per mount, from the scene's first
   * frame, or from the mount when the Ribbon joins a scene already drawing,
   * and a prop change doesn't replay it. Under reduced motion, and for
   * posters, it skips to the finished ribbon. `false` starts on the
   * finished ribbon. Defaults to true.
   */
  intro?: boolean;
  /**
   * TEMPORARY (build-phase tuning only): dev overrides for the feel
   * constants. Removed at the defaults gate. Do not use.
   */
  tuning?: RibbonTuning;
}

// The default colors: a violet near hue 295 and an electric blue near hue
// 250. Hoisted so the default is one array, not a new one per render.
const DEFAULT_COLORS: readonly [string, string] = ['oklch(0.62 0.24 295)', 'oklch(0.68 0.19 250)'];

// First guesses, to be set by eye at the defaults gate.
export function Ribbon({
  strandCount = 64,
  strandWidth = 3,
  colors = DEFAULT_COLORS,
  stripeCount = 2,
  stripeDrift = 1,
  mode = 'glow',
  width = 0.25,
  swing = 0.15,
  wavelength = 1.6,
  angle = 12,
  twist = 0.8,
  curl = 0.3,
  speed = 1,
  twistRoll = 0.12,
  depthContrast = 0.7,
  hoverPulse = false,
  intro = true,
  tuning,
}: RibbonProps) {
  return (
    <RibbonShader
      angle={angle}
      colors={colors}
      curl={curl}
      depthContrast={depthContrast}
      hoverPulse={hoverPulse}
      intro={intro}
      mode={mode}
      speed={speed}
      strandCount={strandCount}
      strandWidth={strandWidth}
      stripeCount={stripeCount}
      stripeDrift={stripeDrift}
      swing={swing}
      tuning={tuning}
      twist={twist}
      twistRoll={twistRoll}
      wavelength={wavelength}
      width={width}
    />
  );
}
