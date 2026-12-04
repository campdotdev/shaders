// Where each strand of a ribbon is, in 3D: a band of strands that waves
// along its length and turns over on itself. Plain TSL math with no state,
// so it runs in any shader stage. Wrap it in a StrandPath and extrudeStrand
// draws it, which is how the Ribbon Source and a Mode 2 user both use it.
// It also says how far each strand is turned toward the viewer, the near
// side, which the caller can use to shade far strands thinner and dimmer.
import { clamp, cos, float, type ShaderNodeObject, sin, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { TSLNode } from '../color-ramp/color-ramp.js';

type TSLValue = ShaderNodeObject<Node>;

export interface RibbonPathOptions {
  /**
   * How long the ribbon is, in units, from `along` 0 to `along` 1. The
   * ribbon is centered, so it runs from -length / 2 to length / 2 on x.
   */
  length: TSLNode | number;
  /** How wide the ribbon is where it lies flat, in units, from its first strand to its last. */
  width: TSLNode | number;
  /** How far the ribbon's center line strays to either side of the x axis at most, in units. */
  swing: TSLNode | number;
  /**
   * The length of the longest wave in the ribbon's sideways sway, in units,
   * above 0. Shorter packs more bends into the same length.
   */
  wavelength: TSLNode | number;
  /**
   * How many times the ribbon turns over per unit of its length. One
   * turn-over is half a turn: the ribbon goes from face-on, through
   * edge-on, to face-on again with its strands in the opposite order. So
   * each turn-over makes one knot. 0 leaves the ribbon flat, and a negative
   * twist turns it the other way.
   */
  twist: TSLNode | number;
  /**
   * Turns the whole ribbon over in place, in turn-overs. Raising it over
   * time rolls the knots along the ribbon. 1 lands every knot where its
   * neighbor was.
   */
  twistPhase: TSLNode | number;
  /**
   * The bend across the ribbon's width, from 0 to 1. 0 is flat. 1 is a
   * shallow trough whose edges rise a quarter of the ribbon's width above
   * its middle.
   */
  curl: TSLNode | number;
  /**
   * TEMPORARY (build-phase tuning only): overrides for the feel constants.
   * Removed at the defaults gate. Do not use.
   */
  tuning?: RibbonPathTuning;
}

/**
 * TEMPORARY (build-phase tuning only): the path's feel constants, each a
 * float as a number or a node, so the Ribbon's "Tuning (dev)" panel can
 * drive them through uniforms. A field left out keeps its value in
 * RIBBON_PATH_TUNING_DEFAULTS, where each one is described. Removed at the
 * defaults gate.
 */
export type RibbonPathTuning = Partial<
  Record<keyof typeof RIBBON_PATH_TUNING_DEFAULTS, TSLNode | number>
>;

export interface RibbonPathResult {
  /**
   * The strand's position, as a vec3 in units. x runs along the ribbon, y
   * across it, and z is depth, positive toward a viewer who looks down the
   * z axis.
   */
  position: TSLValue;
  /**
   * How far the strand is turned toward the viewer, as a float from -1 to
   * 1: its depth from the ribbon's center line, divided by half the
   * ribbon's width. 1 is as near as a strand gets, -1 as far, and 0 is
   * level with the center line. A flat ribbon with no curl reads 0
   * everywhere.
   */
  nearSide: TSLValue;
}

// ---------------------------------------------
// Constants
// ---------------------------------------------

// A full turn and a half turn, in radians. sin() and cos() take radians.
const FULL_TURN = Math.PI * 2;
const HALF_TURN = Math.PI;

/** One sine wave of the ribbon's center line. */
interface SpineWave {
  /**
   * How many of this wave fit in one `wavelength`. The ratios are not whole
   * multiples of each other, so the sum never repeats along the ribbon the
   * way a chord of harmonics would.
   */
  ratio: TSLNode | number;
  /** This wave's share of the total height. A set of waves' shares add to 1. */
  share: TSLNode | number;
  /**
   * How fast the wave travels, in radians per unit of `time`. The sign sets
   * the direction. Each wave has its own, so the sum changes shape as time
   * runs instead of sliding along whole.
   */
  drift: number;
  /** Where the wave starts in its cycle, in radians, so the waves don't all cross 0 together. */
  phase: number;
}

// The center line's sway in depth, toward and away from the viewer. It has
// its own ratios, so it doesn't rise and fall in step with the sideways
// sway.
const DEPTH_WAVES: SpineWave[] = [
  { ratio: 0.71, share: 0.65, drift: 0.8, phase: 2.2 },
  { ratio: 1.47, share: 0.35, drift: -1.1, phase: 5 },
];

/**
 * The path's feel constants. TEMPORARY as an export: the Ribbon's tuning rig
 * reads them as its starting values, and the defaults gate turns them back
 * into private constants.
 */
export const RIBBON_PATH_TUNING_DEFAULTS = {
  // How many of the second and third sway waves fit in one `wavelength`.
  // Not whole numbers, so the three waves never line up the same way twice.
  swayRatio2: 1.83,
  swayRatio3: 2.9,
  // The second and third sway waves' shares of the swing. The long wave
  // gets the rest, 0.6 here. Higher makes the center line busier.
  swayShare2: 0.27,
  swayShare3: 0.13,
  // How far the center line sways in depth, as a share of `swing`. An
  // orthographic camera looking down z, as Mode 1's does, can't see this. A
  // perspective camera can. 0 keeps the center line in one plane.
  depthSway: 0.35,
  // How far a strand's seed moves it from its even place across the ribbon,
  // as a share of the ribbon's width. With 64 strands the even gap is about
  // 0.016, so 0.012 moves a strand by up to about a third of a gap either
  // way. 0 spaces the strands evenly, and higher lets neighbors bunch and
  // part.
  spacingShift: 0.012,
  // The small wave each strand rides on its own, across the ribbon. The
  // size is a share of the ribbon's width, and the rate is how many wobbles
  // fit in one `wavelength`. Higher size frays the ribbon, and higher rate
  // makes the fraying finer.
  wobbleSize: 0.006,
  wobbleRate: 3.3,
};

// How far the ribbon's edges rise above its middle at a curl of 1, as a
// share of half the ribbon's width. 0.5 is a quarter of the whole width.
// Higher deepens the trough a curl of 1 makes. Exported for the Ribbon's
// hover pulses, which bound how far a curled strand can reach.
export const CURL_LIFT = 0.5;

// ---------------------------------------------
// The center line
// ---------------------------------------------

/**
 * Adds `waves` up at a point `distance` units along the ribbon. The result
 * stays between -1 and 1, because each sine does and the shares add to 1.
 *
 * Inside each sin(): distance / wavelength counts long waves, times the
 * ratio counts this wave's, and times a full turn makes that radians. The
 * phase and the drift then slide the wave along.
 */
function sumWaves(
  waves: SpineWave[],
  distance: TSLValue,
  wavelength: TSLValue,
  time: TSLValue,
): TSLValue {
  const turns = distance.div(wavelength).mul(FULL_TURN);

  return waves
    .map((wave) =>
      sin(turns.mul(wave.ratio).add(wave.phase).add(time.mul(wave.drift))).mul(wave.share),
    )
    .reduce((sum, wave) => sum.add(wave));
}

// ---------------------------------------------
// The path
// ---------------------------------------------

/**
 * The position of one strand of a ribbon at a point along it, and how far
 * that point is turned toward the viewer.
 *
 * `along` runs from 0 at the ribbon's start to 1 at its end, `across` is
 * the strand's place among the others from 0 to 1, and `seed` is a random
 * number from 0 to 1 that is fixed per strand. These are the three values
 * extrudeStrand hands a path. `time` moves the ribbon's waves: raise it to
 * make them drift. Every input and option is a float, as a number or a
 * node.
 *
 * It is a pure function of its inputs: the same values always give the same
 * point, so a caller can ask where a strand was at an earlier time.
 */
export function ribbonPath(
  along: TSLNode | number,
  across: TSLNode | number,
  seed: TSLNode | number,
  time: TSLNode | number,
  options: RibbonPathOptions,
): RibbonPathResult {
  const now = float(time);
  const wavelength = float(options.wavelength);
  const swing = float(options.swing);
  const halfWidth = float(options.width).mul(0.5);
  const strandSeed = float(seed);

  // A feel constant: the tuning rig's value when it sends one, or else the
  // default. TEMPORARY, removed at the defaults gate.
  const tuned = (name: keyof typeof RIBBON_PATH_TUNING_DEFAULTS) =>
    float(options.tuning?.[name] ?? RIBBON_PATH_TUNING_DEFAULTS[name]);
  const swayShare2 = tuned('swayShare2');
  const swayShare3 = tuned('swayShare3');

  // The sideways sway of the center line: one long wave and two smaller,
  // faster ones riding on it. The long wave's ratio is 1, because it is the
  // wave `wavelength` measures, and its share is what the other two leave:
  // oneMinus() of their sum, so the three always add to 1.
  const swayWaves: SpineWave[] = [
    { ratio: 1, share: swayShare2.add(swayShare3).oneMinus(), drift: 1, phase: 0 },
    { ratio: tuned('swayRatio2'), share: swayShare2, drift: -0.7, phase: 1.3 },
    { ratio: tuned('swayRatio3'), share: swayShare3, drift: 1.4, phase: 4.1 },
  ];

  // How far along the ribbon this point is, in units, with 0 at the middle.
  // along 0 gives -length / 2 and along 1 gives length / 2.
  const distance = float(along).sub(0.5).mul(options.length);

  // The center line, or spine: where the middle of the ribbon runs. Each sum
  // is within -1 to 1, so `swing` is the furthest the spine ever strays.
  const sway = sumWaves(swayWaves, distance, wavelength, now).mul(swing);
  const depthSway = sumWaves(DEPTH_WAVES, distance, wavelength, now)
    .mul(swing)
    .mul(tuned('depthSway'));

  // ---------------------------------------------
  // The strand's place across the ribbon
  // ---------------------------------------------
  // `edge` runs from -1 at the first strand to 1 at the last, before the
  // seed moves it. Three parts add up:
  //   - across, recentered from 0..1 to -0.5..0.5.
  //   - A fixed shift from the seed, also recentered, so the gaps between
  //     strands are uneven.
  //   - The wobble: a small sine along the strand. seed x a full turn
  //     starts each strand's wobble at its own point in the cycle, and
  //     `time` makes it crawl.
  // All three are shares of the ribbon's width, so doubling the sum gives
  // shares of half the width.
  const shift = strandSeed.sub(0.5).mul(tuned('spacingShift'));
  const wobble = sin(
    distance
      .div(wavelength)
      .mul(tuned('wobbleRate'))
      .mul(FULL_TURN)
      .add(strandSeed.mul(FULL_TURN))
      .add(now),
  ).mul(tuned('wobbleSize'));
  const edge = float(across).sub(0.5).add(shift).add(wobble).mul(2);

  // ---------------------------------------------
  // Twist and curl
  // ---------------------------------------------
  // Cut across, the ribbon is a line of strands, and the twist turns
  // that line by an angle that grows along the ribbon. The line turns in
  // the y-z plane, the plane square to the x axis, and not around the
  // spine's own direction. Where the spine swings steeply the two differ,
  // and the ribbon shears a little instead of banking into the bend. It
  // saves working out the spine's direction at every vertex.
  //
  // At an angle of 0 the line lies along y, face-on to a viewer on the z
  // axis. At a quarter turn it points along z, edge-on, and every strand
  // lands on the same y: a knot. `twist` and `twistPhase` count turn-overs,
  // and a turn-over is a half turn.
  const angle = distance.mul(options.twist).add(options.twistPhase).mul(HALF_TURN);
  const cosine = cos(angle);
  const sine = sin(angle);

  // Curl lifts a strand off the line, at a right angle to it, by the square
  // of its place: nothing at the middle, the most at both edges, the same
  // either side. That is a parabola, which reads as a shallow trough. In
  // shares of half the width, so it scales with the ribbon.
  const lift = edge.mul(edge).mul(options.curl).mul(CURL_LIFT);

  // The strand's offset from the spine, in shares of half the width. Along
  // the turned line the strand sits `edge` out, and the lift pushes it
  // square to the line. (cosine, sine) is the line's direction in y and z,
  // and (-sine, cosine) is the direction square to it. At an angle of 0
  // that leaves y = edge and depth = lift: a flat ribbon whose edges curl
  // toward the viewer.
  const sideways = edge.mul(cosine).sub(lift.mul(sine));
  const depth = edge.mul(sine).add(lift.mul(cosine));

  const position = vec3(
    distance,
    sway.add(sideways.mul(halfWidth)),
    depthSway.add(depth.mul(halfWidth)),
  );

  // `depth` is already the strand's depth from the spine over half the
  // width, which is the near-side amount. The seed's shift and the curl can
  // push it a little past 1, so clamp() holds it in range. The spine's own
  // depth sway is left out: it moves every strand at that point together.
  const nearSide = clamp(depth, -1, 1);

  return { position, nearSide };
}
