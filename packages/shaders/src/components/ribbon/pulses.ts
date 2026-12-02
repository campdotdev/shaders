// The Ribbon's pulses: light that launches from a point on the ribbon, runs
// outward along the strands near that point, and fades. This file holds the
// slots that remember the live pulses, and the math that turns them into
// extra brightness for a strand. ./shader.tsx launches pulses into the
// slots, and ./strands.ts multiplies each strand's brightness by the result.
// No React here.
import {
  abs,
  div,
  float,
  Fn,
  fract,
  If,
  int,
  Loop,
  max,
  type ShaderNodeObject,
  smoothstep,
  step,
  uniform,
  uniformArray,
} from 'three/tsl';
import { type Node, Vector4 } from 'three/webgpu';

import { travelingPulse, type TSLNode } from '../../engine.js';
import type { RibbonTuningUniforms } from './tuning.js';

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
 * when the shader compiles, so this is a constant. Higher lets more pulses
 * overlap and costs every vertex more work.
 */
export const PULSE_SLOT_COUNT = 8;

/**
 * The kind of pulse a cursor sweep launches: it lights only the strands
 * near its launch point. Stored with each pulse, so a later kind can share
 * the slots.
 */
export const HOVER_PULSE = 0;

// The launch time an empty slot holds, in seconds on the pulse clock. The
// clock starts at 0, so a pulse launched this long ago is far older than
// any life and draws nothing.
const NEVER = -10000;

// The shortest a dash and its gap may be together, in units. It only keeps
// a division away from 0 when both sliders are at 0.
const MIN_DASH_PERIOD = 0.0001;

// Where the reach's soft edge starts, as a share of the reach. A strand
// closer to the launch point than this gets the whole pulse, and from here
// out to the reach the pulse falls away to nothing. Lower makes the edge
// softer, and 1 makes it hard.
const REACH_CORE = 0.5;

// ----------------------------------------------------------------------------
// The slots
// ----------------------------------------------------------------------------

/** One pulse, as the Ribbon launches it. */
export interface PulseLaunch {
  /** Where the pulse starts along the ribbon, in units, with 0 at the middle. */
  x: number;
  /** Where the pulse starts across the ribbon, in units, with 0 on the ribbon's axis. */
  y: number;
  /** The kind of pulse, such as HOVER_PULSE. */
  kind: number;
  /** The ribbon's drift phase at launch, as ribbonPath takes it. */
  driftPhase: number;
  /** How far the twist had rolled at launch, in turn-overs. */
  twistPhase: number;
}

export interface PulseSlots {
  /**
   * One vec4 per slot: the launch point's x and y in the ribbon's own space,
   * the pulse clock at launch, and the kind. A uniform array is a list the
   * shader reads that JS can change without a rebuild.
   */
  points: ReturnType<typeof uniformArray>;
  /** One vec4 per slot: the drift phase and the twist phase at launch. The other two are unused. */
  phases: ReturnType<typeof uniformArray>;
  /**
   * The pulse clock, in seconds. The Ribbon advances it by real time on
   * every frame the scene draws. A pulse's age is this minus its launch
   * time.
   */
  clock: ReturnType<typeof uniform<number>>;
  /** Write a pulse into the next slot, launched now. */
  launch: (pulse: PulseLaunch) => void;
}

/**
 * The live pulses, as a ring buffer: a fixed row of slots that launches
 * fill in order, going back to the first slot after the last. So the ninth
 * launch overwrites the first, which is the oldest. Nothing removes a
 * pulse. It stops drawing once it is older than its life.
 */
export function createPulseSlots(): PulseSlots {
  const pointVectors = Array.from(
    { length: PULSE_SLOT_COUNT },
    () => new Vector4(0, 0, NEVER, HOVER_PULSE),
  );
  const phaseVectors = Array.from({ length: PULSE_SLOT_COUNT }, () => new Vector4());

  const clock = uniform(0);
  let next = 0;

  return {
    // three copies the vectors into the shader's list before every draw, so
    // a write to a vector reaches the GPU on the next frame.
    points: uniformArray(pointVectors, 'vec4'),
    phases: uniformArray(phaseVectors, 'vec4'),
    clock,
    launch({ x, y, kind, driftPhase, twistPhase }) {
      pointVectors[next]?.set(x, y, clock.value, kind);
      phaseVectors[next]?.set(driftPhase, twistPhase, 0, 0);
      next = (next + 1) % PULSE_SLOT_COUNT;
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
  /** TEMPORARY: the feel constants, as uniforms (./tuning.ts). */
  tuning: RibbonTuningUniforms;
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
  canvasHeight,
  pathAt,
  tuning,
}: PulseLightInputs): TSLValue {
  // Fn() wraps the math in a real GPU function, which is what lets it hold
  // a variable and a loop. A plain chain of max() calls would also work,
  // but a loop is one copy of the math where the chain is eight.
  return Fn(() => {
    // The brightest pulse so far. toVar() makes it a real GPU variable the
    // loop can write to.
    const brightest = float(0).toVar();

    // Where this vertex is along the ribbon, in units, with 0 at the
    // middle. The same line ribbonPath opens with, so it is the path's own
    // x.
    const alongRibbon = along.sub(0.5).mul(ribbonLength).toVar();

    // How long any strand's pulse can still be drawing: the longest wait
    // the stagger gives a strand, plus one life.
    const longestLife = tuning.pulseLife.add(tuning.pulseStagger).toVar();

    // How close to the launch point a strand has to have been to light up,
    // in units. The reach is in CSS pixels, and a unit is the canvas
    // height, so dividing by the height in CSS pixels converts it.
    const reach = tuning.pulseReach.div(canvasHeight).toVar();

    // One dash and one gap, in units.
    const dashPeriod = max(
      tuning.pulseDashLength.add(tuning.pulseDashGap),
      MIN_DASH_PERIOD,
    ).toVar();

    Loop(
      { start: int(0), end: int(PULSE_SLOT_COUNT), name: 'slot', condition: '<' },
      ({ slot }: LoopVars) => {
        // This slot's pulse. Its values are read out as arguments, never as
        // the start of a chain (the vec-uniform gotcha in
        // docs/agents/tsl.md).
        const point = slots.points.element(slot);
        const phase = slots.phases.element(slot);
        const launchX = float(point.x);
        const launchY = float(point.y);

        // How old the pulse is, in seconds.
        const age = slots.clock.sub(point.z);

        // A pulse older than the longest life draws nothing, so the rest is
        // skipped. Most of the time no pulse is alive, and this saves every
        // vertex eight trips through the path.
        If(age.lessThan(longestLife), () => {
          // ---------------------------------------------
          // The hit test: was this strand near the launch point?
          // ---------------------------------------------
          // The path says where a strand is for any point along it and any
          // pair of phases. So ask it where this strand was at the launch
          // point's x, at the phases the pulse launched with. launchX is in
          // units from the middle, and the path counts `along` from 0 to 1,
          // so divide by the length and add a half.
          //
          // The camera looks straight down z and draws no perspective, so
          // on the canvas the strand was at that point's y. How far that is
          // from the launch point's y is how far the strand passed from the
          // cursor.
          const launchAlong = div(launchX, ribbonLength).add(0.5);
          const then = pathAt(launchAlong, across, seed, float(phase.x), float(phase.y));
          const miss = abs(then.y.sub(launchY));

          // smoothstep() is 0 below its first edge, 1 above its second, and
          // an S-shaped ramp between. oneMinus() flips it: the whole pulse
          // for a strand inside the core of the reach, none beyond the
          // reach, and a soft edge between.
          const hit = smoothstep(reach.mul(REACH_CORE), reach, miss).oneMinus();

          // ---------------------------------------------
          // The pulse on this strand
          // ---------------------------------------------
          // The stagger: each strand's pulse starts late, by a time its
          // seed picks, from no wait at all to the whole stagger. So the
          // strands light one after another instead of as one line across
          // the ribbon. strandAge is how old this strand's own pulse is,
          // and it is below 0 until its wait is over. The strand also fades
          // on this clock, so a strand that starts late still gets the
          // whole pulse, from full brightness.
          const strandAge = age.sub(seed.mul(tuning.pulseStagger));

          // How far this vertex is behind the pulse's front, in units. The
          // front has run speed x strandAge from the launch point, and
          // abs() measures the vertex's distance from that point whichever
          // side it is on, so the pulse runs both ways. Below 0 the front
          // hasn't arrived, which covers a strand still waiting out its
          // stagger.
          const behind = tuning.pulseSpeed.mul(strandAge).sub(abs(alongRibbon.sub(launchX)));

          // One head with a tail behind it, from 0 to 1 (the travelingPulse
          // primitive).
          const light = travelingPulse(behind, strandAge, {
            tail: tuning.pulseTail,
            life: tuning.pulseLife,
          });

          // The dashes: an on-off pattern that cuts the tail into short
          // pieces. behind / period counts dashes back from the front, and
          // fract() keeps the part after the decimal point, so `place` runs
          // from 0 to 1 over one gap and one dash, again and again. step()
          // is 0 while the place is inside the gap's share of that and 1
          // once it is past it. The pattern is measured from the front, so
          // the dashes travel with the pulse.
          //
          // Adding the seed starts each strand's pattern at its own place,
          // so the dashes sit at different spots on neighboring strands
          // even with no stagger. A gap of 0 makes the gap's share 0, and
          // every place is lit: the smooth pulse.
          const dashPlace = fract(behind.div(dashPeriod).add(seed));
          const dashes = step(tuning.pulseDashGap.div(dashPeriod), dashPlace);

          brightest.assign(max(brightest, light.mul(dashes).mul(hit)));
        });
      },
    );

    return brightest;
  })();
}
