'use client';

// Launches the Ribbon's hover pulses: reads the stroke the scene's cursor
// Input worked out each tick, asks ./launch.ts whether it launches a pulse,
// and writes the launch into the slots (./pulses.ts). It also keeps the
// scene drawing while a pulse is alive. With `enabled` false it does
// nothing and never asks the scene for its cursor Input (ADR 0011).
import { useEffect } from 'react';

import { createReducedMotionWatcher, type PushStroke, type Vector2 } from '../../engine.js';
import type { ResizeSignal } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { createHoverLauncher, strokePoint } from './launch.js';
import { HOVER_PULSE, PULSE_SLOT_COUNT, type PulseSlots } from './pulses.js';
import type { RibbonTuningUniforms } from './tuning.js';

/** A uniform's current value, which is all this file reads of one. */
interface Live {
  value: number;
}

export interface HoverPulseInputs {
  /** Whether hover pulses are on: the Ribbon's `hoverPulse` prop. */
  enabled: boolean;
  /** The slots a launch is written into, and the pulse clock. */
  pulses: PulseSlots;
  /** The canvas size, for turning a cursor position into units and CSS pixels. */
  resize: ResizeSignal;
  /** How far the ribbon is turned on the canvas, in degrees. */
  angle: Live;
  /** How far the ribbon's center line strays to either side, in units. */
  swing: Live;
  /** How wide the ribbon is where it lies flat, in units. */
  width: Live;
  /** The ribbon's drift phase and twist phase right now, as the strand pass gives them to ribbonPath. */
  phasesNow: () => { driftPhase: number; twistPhase: number };
  /** TEMPORARY: the feel constants, as uniforms (./tuning.ts). */
  tuning: RibbonTuningUniforms;
}

// The mouse's move since the last tick, or null when it didn't move or
// isn't on the canvas. CursorTrail reads the mouse the same way.
function mouseStroke(inside: boolean, from: Vector2 | null, to: Vector2 | null): PushStroke | null {
  if (!inside || !from || !to) return null;

  return to[0] === from[0] && to[1] === from[1] ? null : { from, to, presence: 1 };
}

export function useHoverPulses({
  enabled,
  pulses,
  resize,
  angle,
  swing,
  width,
  phasesNow,
  tuning,
}: HoverPulseInputs): void {
  const shaderContext = useShaderContext();

  // Created, driven, and disposed in one effect, so a Strict Mode remount
  // starts fresh (the Strict Mode gotcha in docs/agents/tsl.md).
  useEffect(() => {
    if (!shaderContext || !enabled) return undefined;

    const { scheduler } = shaderContext;
    // Asking for the Input is what attaches the scene's pointer listener,
    // so it happens only here, with hover pulses on. The Input adds its own
    // tick when it is created, ahead of the client added below, so each
    // tick reads the stroke the Input just worked out.
    const input = shaderContext.getCursorInput();
    const motion = createReducedMotionWatcher();
    const launcher = createHoverLauncher();

    // Where the mouse was at the last tick, or null while it is off the
    // canvas, and whether it is on the canvas now.
    let previous: Vector2 | null = null;
    let inside = false;

    // The scene parks when every component votes still. While a pulse is
    // alive the Ribbon is not still, so a launch casts a vote to keep
    // drawing, and this holds the way to take the vote back.
    let releaseVote: (() => void) | null = null;
    let aliveUntil = Number.NEGATIVE_INFINITY;

    // A move back onto the canvas starts a new stroke where it lands,
    // instead of one from wherever the mouse left. A parked scene ticks
    // only when asked, so each move on the canvas asks for a frame.
    const stopMoves = input.onMove(() => {
      const nowInside = input.isInside();

      if (!nowInside || !inside) previous = nowInside ? input.getTarget() : null;
      inside = nowInside;
      if (inside) scheduler.requestRender();
    });

    // Nothing ticks during a pause. Resuming starts from where the mouse is
    // now, so a move made during the pause launches nothing.
    const stopPause = scheduler.onPauseChange((paused) => {
      if (!paused) previous = inside ? input.getTarget() : null;
    });

    const gather = () => {
      const now = pulses.clock.value;

      // Take the vote back once the last pulse is over. The scheduler draws
      // one more frame after that, which shows the strands with no pulse.
      if (releaseVote && now >= aliveUntil) {
        releaseVote();
        releaseVote = null;
      }

      // One stroke per tick, in CursorTrail's order: a stroke that code
      // draws beats the mouse, and the mouse beats a scrolling finger.
      const current = input.getTarget();
      const mouse = mouseStroke(inside, previous, current);
      const stroke = input.isScripting() ? input.getScriptedStroke() : (mouse ?? input.getPush());

      previous = inside ? current : null;

      if (!stroke || stroke.presence <= 0) return;

      // Under the `paused` reduced-motion policy the time scale is 0, and
      // the Ribbon launches no pulse. Under the slower policy pulses stay.
      if (motion.scale() <= 0) return;

      const [canvasWidth, canvasHeight] = resize.get();

      if (canvasWidth <= 0 || canvasHeight <= 0) return;

      // How long a pulse can still be drawing after it launches: the
      // longest wait the stagger gives a strand, plus one life.
      const longestLife = tuning.pulseLife.value + tuning.pulseStagger.value;
      const point = strokePoint(stroke.to, canvasWidth / canvasHeight, angle.value);

      const launches = launcher.shouldLaunch(point, now, {
        spacing: tuning.pulseSpacing.value,
        // With launches at least this far apart, the ring of slots comes
        // back around to a slot only after its pulse is over. TEMPORARY:
        // pulseFloor shortens the wait, for tuning how closely pulses
        // follow the cursor.
        floor: (longestLife / PULSE_SLOT_COUNT) * tuning.pulseFloor.value,
        // The furthest a strand gets from the axis, plus the reach, which
        // is in CSS pixels and a unit is the canvas height.
        farthest:
          Math.abs(swing.value) +
          Math.abs(width.value) / 2 +
          tuning.pulseReach.value / canvasHeight,
        canvasHeight,
      });

      if (!launches) return;

      pulses.launch({ x: point[0], y: point[1], kind: HOVER_PULSE, ...phasesNow() });
      aliveUntil = now + longestLife;
      releaseVote ??= scheduler.setIdle(false);
    };

    scheduler.add(gather);

    return () => {
      scheduler.remove(gather);
      stopMoves();
      stopPause();
      motion.dispose();
      releaseVote?.();
    };
  }, [shaderContext, enabled, pulses, resize, angle, swing, width, phasesNow, tuning]);
}
