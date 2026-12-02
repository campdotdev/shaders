// Decides how the cursor's strokes become hover pulses on the Ribbon. A
// hover pulse launches from the path the cursor swept, not from one point,
// so a long pass along the ribbon lights a long stretch of each strand.
// Kept as plain functions with no GPU and no React, so the rules have a
// unit test. ./use-hover-pulses.ts reads the stroke from the scene's cursor
// Input each tick and asks here, then writes the answer into the slots
// (./pulses.ts).
import type { Vector2 } from '../../engine.js';
import { toRibbonSpace } from './pulses.js';

/** The limits a sweep works within. */
export interface SweepGuards {
  /**
   * How far the cursor has to be from where the pulse that follows it
   * started before the next pulse takes over, in CSS pixels. A cursor that
   * rests or creeps keeps one pulse, so it doesn't use every slot.
   */
  spacing: number;
  /**
   * How long one pulse follows the cursor before the next takes over, in
   * seconds. A pulse's path is one straight line, so shorter follows a
   * curved sweep more closely and uses the slots faster.
   */
  follow: number;
  /**
   * How long a pulse is left alone after the cursor lets it go, in seconds.
   * A new pulse never takes the slot of one younger than this.
   */
  keep: number;
  /**
   * How long ago the pulse in the slot the next launch would take was let
   * go, in seconds.
   */
  nextSlotAge: number;
  /**
   * The furthest from the ribbon's axis a point can be and still touch the
   * ribbon, in units. A cursor beyond it paints nothing.
   */
  farthest: number;
  /** How tall the canvas is, in CSS pixels. One unit is this many pixels. */
  canvasHeight: number;
}

/** One tick of the cursor's stroke, in the ribbon's own space, in units. */
export interface SweepStroke {
  /** Where the cursor was at the last tick. */
  from: Vector2;
  /** Where the cursor is now. */
  to: Vector2;
}

/**
 * What a tick's stroke does to the pulses: start a new pulse along the
 * stroke, or stretch the pulse that is still following the cursor out to
 * the cursor's new place.
 */
export type SweepStep =
  | { kind: 'start'; from: Vector2; to: Vector2 }
  | { kind: 'extend'; to: Vector2 };

export interface HoverSweep {
  /**
   * Take one tick. `stroke` is the cursor's move this tick, or null when it
   * didn't move, left the canvas, or pulses are off. `now` is in seconds on
   * the pulse clock. Returns what to do to the slots, or null for nothing.
   */
  step: (stroke: SweepStroke | null, now: number, guards: SweepGuards) => SweepStep | null;
}

/**
 * A cursor position in the ribbon's own space, in units. `point` is as the
 * Input gives it: 0 to 1 across the canvas from its top-left corner, with
 * y down. `aspect` is the canvas's width over its height, and
 * `angleDegrees` is how far the ribbon is turned.
 */
export function strokePoint(
  point: Vector2,
  aspect: number,
  angleDegrees: number,
): [number, number] {
  // To canvas heights from the center, with y up: x spans the aspect ratio
  // and y spans 1, and the Input's y runs the other way.
  return toRibbonSpace((point[0] - 0.5) * aspect, 0.5 - point[1], angleDegrees);
}

// How long a pulse keeps following a cursor that sends no stroke, in
// seconds. The mouse reports less often than the scene draws, so most
// sweeps have ticks with no move in them, and letting go on each one would
// break the light into flickers. Past this the cursor has stopped. Higher
// holds the light under a resting cursor for longer.
const HOLD_SECONDS = 0.1;

/**
 * The sweep rules, with the memory they need. While the cursor is moving
 * over the ribbon, one pulse always follows it: each tick stretches that
 * pulse's path to the cursor. Once the pulse has followed for long enough
 * and far enough, and a slot is free, the next pulse takes over from where
 * it ended, so the light under the cursor never breaks. A pulse is let go
 * when the next takes over, when the cursor stops, or when it leaves the
 * ribbon. It then runs out along the strands and fades.
 */
export function createHoverSweep(): HoverSweep {
  // Whether a pulse is following the cursor, when and where it started,
  // and where its path ends now.
  let following = false;
  let startedAt = 0;
  let start: Vector2 = [0, 0];
  let end: Vector2 = [0, 0];
  // When the cursor last sent a stroke.
  let movedAt = Number.NEGATIVE_INFINITY;

  return {
    step(stroke, now, { spacing, follow, keep, nextSlotAge, farthest, canvasHeight }) {
      if (!stroke) {
        // A tick with no move in it. Keep the pulse where it is for a
        // moment, launched afresh, so it doesn't start to run and then
        // snap back when the next move lands.
        if (following && now - movedAt < HOLD_SECONDS) return { kind: 'extend', to: end };

        following = false;

        return null;
      }

      // The coarse miss check. The ribbon's center line strays at most
      // `swing` from the axis and its strands sit at most half its width
      // from the center line, so a cursor further out than that, plus the
      // pulse's reach, can't light a strand. It is coarse: a cursor inside
      // the limit can still miss, and the shader's own hit test then
      // lights nothing.
      if (Math.abs(stroke.to[1]) > farthest) {
        following = false;

        return null;
      }

      movedAt = now;

      // A slot is free once its pulse has been let go for long enough.
      const slotFree = nextSlotAge >= keep;

      if (following) {
        const pixels = Math.hypot(stroke.to[0] - start[0], stroke.to[1] - start[1]) * canvasHeight;
        const handsOver = slotFree && now - startedAt >= follow && pixels >= spacing;

        // Not yet time for the next pulse, or no slot for it: this one
        // goes on following, so the light stays under the cursor.
        if (!handsOver) {
          end = stroke.to;

          return { kind: 'extend', to: end };
        }

        // The next pulse starts where this one ended, so the two join.
        start = end;
      } else {
        if (!slotFree) return null;

        start = stroke.from;
      }

      following = true;
      startedAt = now;
      end = stroke.to;

      return { kind: 'start', from: start, to: end };
    },
  };
}
