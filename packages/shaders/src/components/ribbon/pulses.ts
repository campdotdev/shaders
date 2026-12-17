// The Ribbon's pulses. A press sends light along every strand and a
// cursor sweep lights the strands it crossed. This file holds the slots
// for live pulses and turns them into extra brightness for a strand.
// ./use-hover-pulses.ts launches pulses into the slots, and ./strands.ts
// multiplies each strand's brightness by the result. No React here.
import {
  abs,
  clamp,
  div,
  dot,
  float,
  Fn,
  fract,
  If,
  int,
  length,
  Loop,
  max,
  min,
  mix,
  type ShaderNodeObject,
  smoothstep,
  step,
  uniform,
  uniformArray,
  vec2,
} from 'three/tsl';
import { type Node, Vector4 } from 'three/webgpu';

import { travelingPulse, type TSLNode } from '../../engine.js';

type TSLValue = ShaderNodeObject<Node>;
// What Loop hands its body: the loop's counter, under the name the loop gives it.
interface LoopVars {
  slot: TSLValue;
}

// ----------------------------------------------------------------------------
// Constants
// ----------------------------------------------------------------------------

/**
 * How many pulses can be alive at once. The shader loops over every slot
 * for every vertex, and the WebGL2 fallback needs a loop's length fixed
 * when the shader compiles, so this is a constant. A sweep is drawn as a
 * chain of pulses, each a straight line, and a pulse keeps its slot for
 * its whole life unless a press takes it. Each piece covers
 * about 0.09 seconds of the sweep at a life of 2.65 seconds. More slots
 * make those pieces shorter, which follows a curved sweep more closely,
 * and cost every vertex more work while pulses are alive.
 */
export const PULSE_SLOT_COUNT = 32;

/**
 * The kind of pulse a cursor sweep launches: it lights only the strands
 * near the path the cursor swept. A press lights all of them.
 */
export const HOVER_PULSE = 0;
export const PRESS_PULSE = 1;
type PulseKind = typeof PRESS_PULSE | typeof HOVER_PULSE;

// Initial speeds in canvas heights per second. A wider range spreads
// neighboring trails further apart as the press travels.
const PRESS_SLOWEST = 0.68;
const PRESS_FASTEST = 1.62;
// The trail falls to 37% this many canvas heights behind its orb.
const PRESS_TAIL = 0.105;

// The seven constants below shape a pulse. They were set by eye at the defaults gate (SHA-337),
// with PULSE_GAIN in ./strands.ts.

// How fast a pulse's light runs along a strand once the cursor lets it go,
// in canvas heights per second. Higher carries it further before it fades.
const PULSE_SPEED = 0.5;

// How long the tail behind a running piece of light is, in canvas heights:
// the light is down to about 37% this far back. Higher leaves more of the
// strand lit behind it.
const PULSE_TAIL = 1.5;

/**
 * How long a pulse lasts on one strand, in seconds, from when that strand's
 * pulse starts. It fades the whole way, so higher also keeps it bright for
 * longer. A sweep is drawn in straight pieces, each a life divided by the
 * slot count long, so higher also makes the pieces longer and a curved
 * sweep more angular.
 */
export const PULSE_LIFE = 2.5;

// Leave the canvas by 80% of a life, while the core still has light.
// With speed falling to zero, distance by then is initial speed times
// the elapsed seconds times the average remaining fraction of speed.
const EXIT_SHARE = 0.8;
const EXIT_TRAVEL = PULSE_LIFE * EXIT_SHARE * (1 - EXIT_SHARE / 2);

/**
 * How long the last strand's light waits before it starts to run along the
 * strand, in seconds. Each strand's seed picks its wait, from none to all
 * of this, and until then the light stays where the cursor left it. 0 lets
 * every strand go together, and higher scatters them.
 */
export const PULSE_STAGGER = 0.15;

/**
 * How close to a strand the cursor has to pass to light it, in CSS pixels.
 * The light fades out over the outer half of this. Higher lights more
 * strands either side of the cursor.
 */
export const PULSE_REACH = 24;

// How far apart along the strands the lit pieces of one sweep are slid, in
// canvas heights. Each strand's piece lands up to half of this before or
// after the spot the cursor crossed it. 0 lines the pieces up into a band
// along the cursor's path, and higher breaks the band into scattered
// dashes.
const PULSE_SCATTER = 0.08;

// How unevenly the strands take a pulse, from 0 to 1. 0 lights every strand
// under a sweep alike. At 1 the strand that takes the least stays dark.
const PULSE_UNEVENNESS = 0.7;

// The launch time an empty slot holds, in seconds on the pulse clock. The
// clock starts at 0, so a pulse launched this long ago is far older than
// any life and draws nothing.
const NEVER = -10000;

// The shortest path a pulse is treated as having, in units, squared. It
// only keeps a division away from 0 when a pulse launches from one point.
const MIN_PATH_LENGTH_SQUARED = 1e-8;

// The shortest stretch along the ribbon a path is treated as covering, in
// units, and the smallest change in the gap between the path and a strand
// from one end of the path to the other, in units. Both only keep a
// division away from 0: for a path straight across the ribbon, and for a
// path that runs level with a strand.
const MIN_STRETCH = 1e-4;
const MIN_GAP_CHANGE = 1e-6;

// The multipliers that scramble a strand's seed into two more random
// numbers. Any large numbers that aren't whole work. They differ so the two
// answers are unrelated.
const SLIDE_SCRAMBLE = 61.73;
const PICK_SCRAMBLE = 127.31;

// Where the reach's soft edge starts, as a share of the reach. A strand
// closer to the launch point than this gets the whole pulse, and from here
// out to the reach the pulse falls away to nothing. Lower makes the edge
// softer, and 1 makes it hard.
const REACH_CORE = 0.5;

// ----------------------------------------------------------------------------
// The slots
// ----------------------------------------------------------------------------

/** Where a pulse's path ends, and the shape the ribbon is in at that moment. */
export interface PulseEnd {
  /** Where the path ends along the ribbon, in units, with 0 at the middle. */
  x: number;
  /** Where the path ends across the ribbon, in units, with 0 on the ribbon's axis. */
  y: number;
  /** The ribbon's drift phase right now, as ribbonPath takes it. */
  driftPhase: number;
  /** How far the twist has rolled right now, in turn-overs. */
  twistPhase: number;
}

/** One pulse, as the Ribbon launches it. */
export interface PulseLaunch extends PulseEnd {
  /** Where the path starts along the ribbon, in units. The same as `x` for a pulse from one point. */
  fromX: number;
  /** Where the path starts across the ribbon, in units. */
  fromY: number;
  /** The kind of pulse, such as HOVER_PULSE. */
  kind: PulseKind;
  /** Stored energy on release, from 0 for an immediate release to 1 for a full hold. */
  strength?: number;
}

export interface PulseSlots {
  /**
   * One vec4 per slot: the x and y where the pulse's path ends, in the
   * ribbon's own space, the pulse clock when the cursor reached that end,
   * and the kind. A uniform array is a list the shader reads that JS can
   * change without a rebuild.
   */
  points: ReturnType<typeof uniformArray>;
  /**
   * One vec4 per slot: the x and y where the pulse's path starts, and the
   * pulse clock when the cursor was there. The fourth holds press strength.
   */
  starts: ReturnType<typeof uniformArray>;
  /** One vec4 per slot: the drift phase and the twist phase at launch. The other two are unused. */
  phases: ReturnType<typeof uniformArray>;
  /**
   * The pulse clock, in seconds. The Ribbon advances it by real time on
   * every frame the scene draws. A pulse's age is this minus its launch
   * time.
   */
  clock: ReturnType<typeof uniform<number>>;
  /** Pointer x and y in ribbon space, charge from 0 to 1, and 1 while held. */
  charge: ReturnType<typeof uniform<Vector4>>;
  /** Launch now. Hover waits for a free slot, while a press can reclaim a live one. */
  launch: (pulse: PulseLaunch) => number;
  /**
   * Age in seconds of the oldest path end. Hover can start a new path
   * once this reaches a full lifetime.
   */
  nextSlotAge: () => number;
  /**
   * Move the end of a slot's path to where the cursor is now. A pulse that
   * follows the cursor calls this on every tick the cursor moves. The
   * start of the path keeps its place and its time, so the light there
   * goes on running and fading while the path grows.
   */
  extend: (slot: number, end: PulseEnd) => void;
  /** Whether the strand pass should prepare the orbs before the first press. */
  pressEnabled: boolean;
  /** Whether the strand pass needs to draw any press orbs. */
  hasLivePress: () => boolean;
  /** Whether any trail still needs another frame. */
  hasLivePulse: () => boolean;
  /** Empty all slots or just the ones holding a particular kind of pulse. */
  clear: (kind?: PulseKind) => void;
}

/**
 * The GPU reads fixed slots. Only their indices change order on the CPU,
 * so a pulse following the cursor keeps the same slot until it is replaced.
 */
export function createPulseSlots(): PulseSlots {
  const pointVectors = Array.from(
    { length: PULSE_SLOT_COUNT },
    () => new Vector4(0, 0, NEVER, HOVER_PULSE),
  );
  const startVectors = Array.from({ length: PULSE_SLOT_COUNT }, () => new Vector4(0, 0, NEVER, 0));
  const phaseVectors = Array.from({ length: PULSE_SLOT_COUNT }, () => new Vector4());

  const clock = uniform(0);
  const charge = uniform(new Vector4(0, 0, 0, 0));
  // Oldest path end first, including the order of launches within one
  // frame. Extending a stroke makes it newer than any intervening presses.
  const order = pointVectors.map((_, slot) => slot);
  const endAt = (slot: number | undefined) => pointVectors[slot ?? 0]?.z ?? NEVER;
  const nextSlotAge = () => clock.value - endAt(order[0]);
  // Only hover waits for a stagger. A slightly newer press can expire
  // before the oldest hover, so check every slot before evicting one.
  const isLive = (point: Vector4 | undefined) => {
    if (!point) return false;
    const lifetime = point.w === PRESS_PULSE ? PULSE_LIFE : PULSE_LIFE + PULSE_STAGGER;

    return clock.value - point.z < lifetime;
  };
  const slotForPress = () =>
    order.find((slot) => !isLive(pointVectors[slot])) ??
    order.find((slot) => pointVectors[slot]?.w === HOVER_PULSE) ??
    order[0] ??
    0;
  const markNewest = (slot: number) => {
    if (order.at(-1) === slot) return;
    const index = order.indexOf(slot);

    order.copyWithin(index, index + 1);
    order[order.length - 1] = slot;
  };

  return {
    // three copies the vectors into the shader's list before every draw, so
    // a write to a vector reaches the GPU on the next frame.
    points: uniformArray(pointVectors, 'vec4'),
    starts: uniformArray(startVectors, 'vec4'),
    phases: uniformArray(phaseVectors, 'vec4'),
    clock,
    charge,
    launch({ x, y, fromX, fromY, kind, strength = 0, driftPhase, twistPhase }) {
      // An empty or expired slot always wins. When all slots are live,
      // a press replaces the oldest hover. Only a full row of presses
      // can force a press to give way to a newer one.
      const slot = kind === PRESS_PULSE ? slotForPress() : (order[0] ?? 0);

      pointVectors[slot]?.set(x, y, clock.value, kind);
      startVectors[slot]?.set(fromX, fromY, clock.value, strength);
      phaseVectors[slot]?.set(driftPhase, twistPhase, 0, 0);
      markNewest(slot);

      return slot;
    },
    nextSlotAge,
    pressEnabled: false,
    hasLivePress: () =>
      charge.value.w > 0 || pointVectors.some((point) => point.w === PRESS_PULSE && isLive(point)),
    hasLivePulse: () => pointVectors.some(isLive),
    clear(kind) {
      if (kind !== HOVER_PULSE) charge.value.set(0, 0, 0, 0);
      for (const [slot, point] of pointVectors.entries()) {
        if (kind !== undefined && point.w !== kind) continue;
        point.z = NEVER;
        const start = startVectors[slot];

        if (start) start.z = NEVER;
      }
      // Keep empty slots first without changing the relative order of
      // pulses that launched on the same frame.
      if (kind !== undefined) order.sort((a, b) => endAt(a) - endAt(b));
    },
    extend(slot, { x, y, driftPhase, twistPhase }) {
      const point = pointVectors[slot];
      const phase = phaseVectors[slot];

      if (!point || !phase) return;

      point.set(x, y, clock.value, point.w);
      phase.set(driftPhase, twistPhase, 0, 0);
      markNewest(slot);
    },
  };
}

/**
 * A point on the canvas, in the ribbon's own space. Both are in units of
 * the canvas height from the canvas's center, with y up. The ribbon is
 * drawn turned by `angleDegrees`, counter-clockwise, so this turns the
 * point back the other way: the answer's x runs along the ribbon and its y
 * across it, whatever the angle.
 */
export function toRibbonSpace(x: number, y: number, angleDegrees: number): [number, number] {
  const angle = (angleDegrees * Math.PI) / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);

  return [x * cosine + y * sine, y * cosine - x * sine];
}

// ----------------------------------------------------------------------------
// The light
// ----------------------------------------------------------------------------

// All the heads break away from the pointer together. The first quarter
// second carries them onto their strands. One minus the cube of the time
// remaining rises fastest at release and comes to rest at 1.
const LAUNCH_SECONDS = 0.25;
// Extra travel in canvas heights at full charge. Vary it by strand so
// the heads fan out as soon as they leave the pointer.
const LAUNCH_NEAR = 0.065;
const LAUNCH_FAR = 0.19;

// The same strand seed determines hover scatter and press speed.
export function strandSlide(seed: TSLValue) {
  return fract(seed.mul(SLIDE_SCRAMBLE)).toVar();
}

export function pressMotion(
  elapsed: TSLValue,
  pick: TSLValue,
  start: TSLValue,
  exit: TSLNode,
  strength: TSLValue,
) {
  const age = clamp(elapsed, 0, PULSE_LIFE).toVar();
  const remaining = clamp(age.div(LAUNCH_SECONDS), 0, 1).oneMinus().toVar();
  const launch = remaining.mul(remaining).mul(remaining).oneMinus().toVar();

  // Both directions share one run. The farther edge is half a canvas
  // plus the offset of the press from center. Give even the slowest
  // strand enough speed to clear it. Keep a spread on wide canvases
  // where a single speed floor would line all the heads up again.
  const minimum = abs(start).add(exit).div(EXIT_TRAVEL).toVar();
  const speed = max(mix(PRESS_SLOWEST, PRESS_FASTEST, pick), minimum.mul(mix(1, 1.5, pick)));
  // The slower outward travel continues after the initial launch. Its
  // speed drops linearly to zero over the lifetime of a pulse.
  const run = age
    .mul(speed)
    .mul(age.div(2 * PULSE_LIFE).oneMinus())
    .add(launch.mul(strength).mul(mix(LAUNCH_NEAR, LAUNCH_FAR, pick)))
    .toVar();

  return { age, run, launch };
}

export interface PulseLightInputs {
  /** The live pulses. */
  slots: PulseSlots;
  /** How far along its strand the vertex is, a float from 0 to 1. */
  along: TSLValue;
  /** The strand's place among the others, a float from 0 to 1. */
  across: TSLValue;
  /** The strand's random number, a float from 0 to 1. */
  seed: TSLValue;
  /** How long the ribbon is, in units. */
  ribbonLength: TSLNode;
  /** Distance along the ribbon from center to clear the canvas, including the halo. */
  pressExit: TSLNode;
  /** How tall the canvas is, in CSS pixels. */
  canvasHeight: TSLNode;
  /**
   * Where a strand was, as a vec3 in units, at a point along it and at a
   * drift phase and a twist phase: ribbonPath with the Ribbon's shape.
   */
  pathAt: (
    along: TSLValue,
    across: TSLValue,
    seed: TSLValue,
    driftPhase: TSLValue,
    twistPhase: TSLValue,
  ) => TSLValue;
}

/**
 * How much pulse a vertex shows, as a float node from 0 to 1: the brightest
 * of the live pulses at that vertex. It runs in the vertex stage, the part
 * of a shader that runs once per vertex.
 *
 * Taking the brightest, and not the sum, means a strand that three pulses
 * cross is as bright as one pulse makes it and never three times brighter.
 */
export function pulseLight({
  slots,
  along,
  across,
  seed,
  ribbonLength,
  pressExit,
  canvasHeight,
  pathAt,
}: PulseLightInputs): TSLValue {
  // Fn() wraps the math in a real GPU function, which is what lets it hold
  // a variable and a loop. A plain chain of max() calls would also work,
  // but a loop is one copy of the math where the chain is one per slot.
  return Fn(() => {
    // The brightest pulse so far. toVar() makes it a real GPU variable the
    // loop can write to.
    const brightest = float(0).toVar();

    // Two more random numbers for the strand, from 0 to 1, made from its
    // seed. Multiplying the seed by a large number and keeping only the
    // part after the decimal point, with fract(), scrambles it: two strands
    // with close seeds get far-apart answers, and each multiplier gives an
    // answer unrelated to the other's.
    const slide = strandSlide(seed);
    const pick = fract(seed.mul(PICK_SCRAMBLE));

    // Where this vertex is along the ribbon, in units, with 0 at the
    // middle: the line ribbonPath opens with, so it is the path's own x.
    //
    // Then the scatter slides it by a distance the strand's `slide` picks,
    // from half the scatter one way to half the other. Every test below
    // reads the slid x, so each strand's light lands a little before or
    // after the spot the cursor crossed it. Without that, a cursor that
    // cuts across the ribbon lights every strand at the same x, and the
    // lit pieces line up into one band that draws the cursor's path.
    const strandX = along.sub(0.5).mul(ribbonLength).toVar();
    const alongRibbon = strandX.add(slide.sub(0.5).mul(PULSE_SCATTER)).toVar();

    // How much of a pulse this strand shows, from 1 minus the unevenness
    // for the strand that takes the least to 1 for the one that takes the
    // most. Its `pick` places it between them. So neighboring strands
    // under the same sweep light by different amounts, as separate dashes.
    const strandShare = mix(1 - PULSE_UNEVENNESS, 1, pick).toVar();

    // How long any strand's pulse can still be drawing: the longest wait
    // the stagger gives a strand, plus one life.
    const longestLife = PULSE_LIFE + PULSE_STAGGER;

    // How close to the launch point a strand has to have been to light up,
    // in units. The reach is in CSS pixels, and a unit is the canvas
    // height, so dividing by the height in CSS pixels converts it.
    const reach = float(PULSE_REACH).div(canvasHeight).toVar();

    Loop(
      { start: int(0), end: int(PULSE_SLOT_COUNT), name: 'slot', condition: '<' },
      ({ slot }: LoopVars) => {
        // This slot's pulse. Its values are read out as arguments, never as
        // the start of a chain (the vec-uniform gotcha in
        // docs/agents/tsl.md).
        const point = slots.points.element(slot);
        const phase = slots.phases.element(slot);
        const origin = slots.starts.element(slot);
        const end = vec2(float(point.x), float(point.y));
        const start = vec2(float(origin.x), float(origin.y));

        // How long ago the cursor was at the end of the path, in seconds.
        // The end is the newer of the path's two ends.
        const sinceEnd = slots.clock.sub(point.z);

        // Keep the two Ifs side by side. With a nested If, three r170
        // fails to build the inner condition in this loop.
        const kind = float(point.w);

        // Fade in the strand trails as the orbs reach the ribbon. A
        // release in empty space starts with light only at the pointer.
        If(sinceEnd.lessThan(PULSE_LIFE).and(kind.equal(PRESS_PULSE)), () => {
          const { age, run, launch } = pressMotion(
            sinceEnd,
            slide,
            float(point.x),
            pressExit,
            float(origin.w),
          );
          const behind = run.sub(abs(strandX.sub(float(point.x)))).toVar();
          const arrived = smoothstep(-0.018, 0, behind);
          const tail = mix(PRESS_TAIL, PRESS_TAIL * 1.65, float(origin.w));
          const trail = travelingPulse(max(behind, 0), age, { tail, life: PULSE_LIFE });

          brightest.assign(max(brightest, trail.mul(arrived).mul(strandShare).mul(launch)));
        });

        // Once even the newest end of the path is older than the longest
        // life, the pulse draws nothing, so the rest is skipped. Most of
        // the time no pulse is alive, and this saves every vertex a
        // trip through the path for each slot.
        //
        // Every value below that is read more than once ends in toVar(),
        // which makes it a GPU variable. Inside an If, TSL writes a plain
        // node out in full at each place it is read, and each copy holds
        // copies of the nodes it reads. Without the variables the chain
        // from the gaps to the light came out as 37 MB of GLSL (the
        // first-use gotcha in docs/agents/tsl.md).
        If(sinceEnd.lessThan(longestLife).and(kind.equal(HOVER_PULSE)), () => {
          // ---------------------------------------------
          // The launch region: where the path came within reach of this strand
          // ---------------------------------------------
          // The pulse launched from a path: the straight line the cursor
          // swept from `start` to `end`. Along the ribbon, that path covers
          // the stretch of x between its two ends. A strand takes light only
          // from the part of the stretch where the path came within reach
          // of it: its launch region. A pass along a strand stays near it
          // the whole way, so the region is the whole stretch. A slanted
          // cut across a strand meets it at one point, so the region is
          // short, and the light runs outward from there along the rest of
          // the strand.
          //
          // The path says where a strand is for any point along it and any
          // pair of phases (more below). Ask it where this strand was at
          // the stretch's two ends, at the phases the pulse launched with.
          // The gap at each end is how far the cursor was above the strand
          // there, across the ribbon, in units. Between the ends, treat the
          // gap as changing in a straight line with the share of the path,
          // from `gapStart` at 0 to `gapEnd` at 1.
          const strandAtStart = pathAt(
            div(start.x, ribbonLength).add(0.5),
            across,
            seed,
            float(phase.x),
            float(phase.y),
          );
          const strandAtEnd = pathAt(
            div(end.x, ribbonLength).add(0.5),
            across,
            seed,
            float(phase.x),
            float(phase.y),
          );
          const gapStart = start.y.sub(strandAtStart.y).toVar();
          const gapEnd = end.y.sub(strandAtEnd.y).toVar();

          // The hit test below measures the miss square to the path, and a
          // gap straight across the ribbon is longer than that miss by the
          // path's length over its run along the ribbon. So the gap may be
          // the reach times that much. A path straight across the ribbon
          // has no run, and MIN_STRETCH keeps the division away from 0.
          const pathArrow = end.sub(start).toVar();
          const reachAcross = reach
            .mul(length(pathArrow).div(max(abs(pathArrow.x), MIN_STRETCH)))
            .toVar();

          // Hold gapChange away from 0 and keep its sign, so a path level
          // with a strand gets two far-apart shares below, which clamp to
          // the whole path when it is in reach and to one end when it is
          // not. step(0, x) is 1 when x is 0 or more and 0 below, so
          // gapSign is 1 or -1. A select() here throws when three r170
          // builds it inside this If.
          const gapChange = gapEnd.sub(gapStart);
          const gapSign = step(0, gapChange).mul(2).sub(1);
          const safeGapChange = max(abs(gapChange), MIN_GAP_CHANGE).mul(gapSign).toVar();

          // The first and last shares of the path where the gap was within
          // `limit` of 0. The gap is gapStart + gapChange x share, so it is
          // exactly `limit` on one side and `-limit` on the other at
          // share = (+-limit - gapStart) / gapChange, and inside between
          // them. clamp() keeps both on the path, so a strand the path
          // never came that near gets one point, at the end where the gap
          // was smaller, which is as near as the path came.
          const sharesWithin = (limit: TSLValue): [TSLValue, TSLValue] => {
            const shareBelow = limit.negate().sub(gapStart).div(safeGapChange);
            const shareAbove = limit.sub(gapStart).div(safeGapChange);

            return [
              clamp(min(shareBelow, shareAbove), 0, 1).toVar(),
              clamp(max(shareBelow, shareAbove), 0, 1).toVar(),
            ];
          };

          // The launch region is where the path came within the reach.
          // These are its two ends along the ribbon, in units, and when the
          // cursor was at each, on the pulse clock. mix() reads both off the
          // path: the start's at a share of 0, the end's at 1.
          const [firstShare, lastShare] = sharesWithin(reachAcross);
          const firstX = mix(start.x, end.x, firstShare).toVar();
          const lastX = mix(start.x, end.x, lastShare).toVar();
          const firstAt = mix(float(origin.z), float(point.z), firstShare);
          const lastAt = mix(float(origin.z), float(point.z), lastShare);

          // The core of the region is where the path came within the core
          // of the reach, so the hit test there gives the whole pulse. Its
          // ends along the ribbon, in units.
          const [coreFirstShare, coreLastShare] = sharesWithin(reachAcross.mul(REACH_CORE));
          const coreFirstX = mix(start.x, end.x, coreFirstShare);
          const coreLastX = mix(start.x, end.x, coreLastShare);

          // ---------------------------------------------
          // The hit test: did the cursor's path cross this strand here?
          // ---------------------------------------------
          // clamp() gives the point of the launch region nearest this
          // vertex: the vertex's own x while it is inside the region, and
          // the nearer end otherwise. The light runs out from there.
          const nearest = clamp(alongRibbon, min(firstX, lastX), max(firstX, lastX)).toVar();

          // Where to test the hit: `nearest` while it is in the core, and
          // the nearer end of the core otherwise. At the launch region's
          // own ends the path was a whole reach away, so a test there would
          // give no light at all, and the light that runs out of the region
          // would carry none. The core's ends are where the strand took the
          // whole pulse, so that light runs out at full strength.
          const hitX = clamp(
            nearest,
            min(coreFirstX, coreLastX),
            max(coreFirstX, coreLastX),
          ).toVar();

          // Ask the path where this strand was at that x, at the phases the
          // pulse launched with. `hitX` is in units from the middle, and
          // the path counts `along` from 0 to 1, so divide by the length and
          // add a half. The camera looks straight down z and draws no
          // perspective, so the answer's x and y are where the strand was
          // on the canvas.
          const then = pathAt(
            div(hitX, ribbonLength).add(0.5),
            across,
            seed,
            float(phase.x),
            float(phase.y),
          );
          const strandThen = vec2(hitX, then.y);

          // How far that point of the strand was from the cursor's path.
          // dot() of two arrows multiplies their lengths by how much they
          // point the same way. Dividing by the path's length squared turns
          // that into `share`: how far along the path the closest point is,
          // from 0 at the start to 1 at the end, and clamp() keeps it on
          // the path. The distance to that closest point is the miss.
          const fromStart = strandThen.sub(start).toVar();
          const share = clamp(
            dot(fromStart, pathArrow).div(max(dot(pathArrow, pathArrow), MIN_PATH_LENGTH_SQUARED)),
            0,
            1,
          ).toVar();
          const miss = length(fromStart.sub(pathArrow.mul(share)));

          // smoothstep() is 0 below its first edge, 1 above its second, and
          // an S-shaped ramp between. oneMinus() flips it: the whole pulse
          // where the cursor passed inside the core of the reach, none
          // beyond the reach, and a soft edge between.
          //
          // Inside the launch region this is worked out at the vertex's own
          // x, so a strand lights exactly where the cursor ran over it: a
          // long pass along a strand lights a long piece of it, and a cut
          // across lights a short one.
          const hit = smoothstep(reach.mul(REACH_CORE), reach, miss).oneMinus();

          // ---------------------------------------------
          // The pulse on this strand
          // ---------------------------------------------
          // The cursor took time to sweep the path, so each point of it
          // launched its light at its own moment. mix() reads that moment
          // off the path: the start's time at a share of 0, the end's at
          // 1, and in between for a point in between. So the light near
          // the start is already running and fading while the cursor is
          // still drawing the far end.
          const launchedAt = mix(float(origin.z), float(point.z), share);

          // The stagger: each strand's light starts to run late, by a time
          // its seed picks, from no wait at all to the whole stagger. Until
          // then it stays where the cursor left it, at full brightness, so
          // the strands let go one after another. max() holds each age at
          // 0 through the wait.
          const wait = seed.mul(PULSE_STAGGER).toVar();
          const strandAge = max(slots.clock.sub(launchedAt).sub(wait), 0).toVar();

          // How far the light from the nearest point of the launch region
          // has run along the strand, in units. It runs both ways.
          const run = strandAge.mul(PULSE_SPEED);

          // No light has arrived until that run covers the distance to the
          // nearest point. Inside the region that distance is 0, so the
          // strand is lit from the moment the cursor passes. Past the run
          // the light falls away over one reach, not at a hard line, so a
          // lit piece ends as softly as its sides do.
          const toNearest = abs(alongRibbon.sub(nearest));
          const arrived = smoothstep(run, run.add(reach), toNearest).oneMinus();

          // Every point of the launch region sends a head of light this
          // way, one after another, and the vertex stays at full brightness
          // while heads are still arriving. The last ones come from the
          // region's two ends. For each end: how far its light has run,
          // less how far away the end is, is how far its head is past this
          // vertex, and below 0 it hasn't come yet. min() takes the end
          // whose head is the later of the two, and max() holds the answer
          // at 0 until it has passed. From then on the vertex is that far
          // behind the last head, and the tail fades it (the travelingPulse
          // primitive).
          const pastFirst = max(slots.clock.sub(firstAt).sub(wait), 0)
            .mul(PULSE_SPEED)
            .sub(abs(alongRibbon.sub(firstX)));
          const pastLast = max(slots.clock.sub(lastAt).sub(wait), 0)
            .mul(PULSE_SPEED)
            .sub(abs(alongRibbon.sub(lastX)));
          const light = travelingPulse(max(min(pastFirst, pastLast), 0), strandAge, {
            tail: PULSE_TAIL,
            life: PULSE_LIFE,
          });

          brightest.assign(max(brightest, light.mul(arrived).mul(hit).mul(strandShare)));
        });
      },
    );

    return brightest;
  })();
}
