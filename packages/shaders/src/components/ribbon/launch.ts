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
   * How long one pulse follows the cursor before the next takes over, in
   * seconds. While a pulse follows, its path is one straight line from
   * where it started to the cursor, which swings around its start as the
   * cursor turns. So shorter keeps that swing too small to see. Each
   * takeover uses a slot, so this can't be shorter than a pulse's life
   * divided by one less than the slot count.
   */
  follow: number;
  /**
   * How long a pulse is left alone after the cursor lets it go, in seconds:
   * a pulse's whole life. A new hover never takes a slot sooner. A press
   * can reclaim the oldest hover if all the slots are live.
   */
  keep: number;
  /**
   * How long ago the cursor let go of the pulse in the slot the next launch
   * would take, in seconds.
   */
  nextSlotAge: number;
  /**
   * The furthest from the ribbon's axis a point can be and still touch the
   * ribbon, in units. A cursor beyond it paints nothing.
   */
  farthest: number;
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
  /**
   * Let go of the pulse that is following the cursor, so the next stroke
   * starts a new pulse where that stroke starts. Call it when the cursor's
   * path breaks off, such as when the mouse leaves the canvas.
   */
  letGo: () => void;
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
// use a slot per tick. Past this the cursor has stopped. Higher lets a
// pulse pick up again after a longer rest.
const HOLD_SECONDS = 0.1;

/**
 * The sweep rules, with the memory they need. While the cursor is moving
 * over the ribbon, one pulse always follows it: each tick stretches that
 * pulse's path to the cursor. Once the pulse has followed for long enough
 * and a slot is free, the next pulse takes over from where it ended, so
 * the light under the cursor never breaks. A pulse is let go when the next
 * takes over, when the cursor stops, when it leaves the ribbon, or when
 * the caller calls `letGo`. From then on its path never changes, and it
 * runs out along the strands and fades.
 */
export function createHoverSweep(): HoverSweep {
  // Whether a pulse is following the cursor, when it started, and where
  // its path ends now.
  let following = false;
  let startedAt = 0;
  let end: Vector2 = [0, 0];
  // When the cursor last sent a stroke.
  let movedAt = Number.NEGATIVE_INFINITY;

  return {
    step(stroke, now, { follow, keep, nextSlotAge, farthest }) {
      if (!stroke) {
        // A tick with no move in it. The pulse goes on following for a
        // moment, so the next move stretches it instead of starting
        // another.
        if (following && now - movedAt < HOLD_SECONDS) return null;

        following = false;

        return null;
      }

      // The coarse miss check. The ribbon's center line strays at most
      // `swing` from the axis and its strands sit within a bound the caller
      // works out from the width and the curl, so a cursor further out than
      // that, plus the pulse's reach, can't light a strand. It is coarse: a cursor inside
      // the limit can still miss, and the shader's own hit test then
      // lights nothing. A stroke misses only when both its ends are out on
      // the same side, so the stroke that leaves the ribbon still counts,
      // and so does one that crosses it whole in a tick.
      const [fromY, toY] = [stroke.from[1], stroke.to[1]];

      if (Math.min(fromY, toY) > farthest || Math.max(fromY, toY) < -farthest) {
        following = false;

        return null;
      }

      movedAt = now;

      // A slot is free once the cursor let go of its pulse a whole life
      // ago.
      const slotFree = nextSlotAge >= keep;

      if (following) {
        // Not yet time for the next pulse, or no slot for it: this one
        // goes on following, so the light stays under the cursor.
        if (!slotFree || now - startedAt < follow) {
          end = stroke.to;

          return { kind: 'extend', to: end };
        }

        // The next pulse starts where this one ended, so the two join.
        const from = end;

        startedAt = now;
        end = stroke.to;

        return { kind: 'start', from, to: end };
      }

      // No pulse is following and no slot is free: this stroke lights
      // nothing, and the next one tries again.
      if (!slotFree) return null;

      const { from } = stroke;

      following = true;
      startedAt = now;
      end = stroke.to;

      return { kind: 'start', from, to: end };
    },
    letGo() {
      following = false;
    },
  };
}
