// Decides when a cursor stroke launches a hover pulse on the Ribbon, and
// where. Kept as plain functions with no GPU and no React, so the rules
// have a unit test. ./shader.tsx reads the stroke from the scene's cursor
// Input each tick and asks here, then writes the launch into the slots
// (./pulses.ts).
import type { Vector2 } from '../../engine.js';
import { toRibbonSpace } from './pulses.js';

/** The limits a launch has to pass. */
export interface LaunchGuards {
  /**
   * How far the cursor has to be from the last launch point before it
   * launches again, in CSS pixels. Higher spaces the pulses of one sweep
   * further apart, so a slow drag launches few.
   */
  spacing: number;
  /**
   * The shortest time between two launches, in seconds. Set to a pulse's
   * whole life divided by the slot count, it keeps a new pulse from ever
   * taking the slot of one that is still alive.
   */
  floor: number;
  /**
   * The furthest from the ribbon's axis a point can be and still touch the
   * ribbon, in units. A point beyond it launches nothing.
   */
  farthest: number;
  /** How tall the canvas is, in CSS pixels. One unit is this many pixels. */
  canvasHeight: number;
}

export interface HoverLauncher {
  /**
   * Whether a cursor at `point` launches a pulse at time `now`, in seconds
   * on the pulse clock. `point` is in the ribbon's own space, in units. A
   * yes counts as the launch: the next call measures from this point and
   * this time.
   */
  shouldLaunch: (point: Vector2, now: number, guards: LaunchGuards) => boolean;
}

/**
 * Where a stroke's end is, in the ribbon's own space, in units. `point` is
 * a cursor position as the Input gives it: 0 to 1 across the canvas from
 * its top-left corner, with y down. `aspect` is the canvas's width over
 * its height, and `angleDegrees` is how far the ribbon is turned.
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

/** The launch rules, with the memory of the last launch they need. */
export function createHoverLauncher(): HoverLauncher {
  let lastPoint: Vector2 | null = null;
  let lastTime = Number.NEGATIVE_INFINITY;

  return {
    shouldLaunch(point, now, { spacing, floor, farthest, canvasHeight }) {
      // The coarse miss check. The ribbon's center line strays at most
      // `swing` from the axis and its strands sit at most half its width
      // from the center line, so a point further out than that, plus the
      // pulse's reach, can't light a strand. It is coarse: a point inside
      // the limit can still miss, and the shader's own hit test then
      // lights nothing.
      if (Math.abs(point[1]) > farthest) return false;

      if (now - lastTime < floor) return false;

      if (lastPoint) {
        const pixels = Math.hypot(point[0] - lastPoint[0], point[1] - lastPoint[1]) * canvasHeight;

        if (pixels < spacing) return false;
      }

      lastPoint = point;
      lastTime = now;

      return true;
    },
  };
}
