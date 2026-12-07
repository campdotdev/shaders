'use client';

// Launches the Ribbon's hover pulses: reads the stroke the scene's cursor
// Input worked out each tick, asks ./launch.ts whether it starts a pulse or
// stretches the one that is following the cursor, and writes the answer
// into the slots (./pulses.ts). It also keeps the scene drawing while a
// pulse is alive, and runs the pulse clock. With `enabled` false it does nothing and never asks the
// scene for its cursor Input (ADR 0011).
import { useEffect } from 'react';

import {
  createReducedMotionWatcher,
  type PushStroke,
  type SchedulerTick,
  type Vector2,
} from '../../engine.js';
import { CURL_LIFT } from '../../primitives/strand/ribbon-path.js';
import type { ResizeSignal } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { createHoverSweep, strokePoint } from './launch.js';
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
  /** How far the ribbon bends across its width, from 0 to 1. */
  curl: Live;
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
  curl,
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
    const sweep = createHoverSweep();
    // The slot of the pulse that is following the cursor.
    let followingSlot = 0;

    // Where the mouse was at the last tick, or null while it is off the
    // canvas, and whether it is on the canvas now.
    let previous: Vector2 | null = null;
    let inside = false;
    // Whether a scripted stroke's point was attached at the last tick.
    let wasScripting = false;

    // The scene parks when every component votes still. While a pulse is
    // alive the Ribbon is not still, so a launch casts a vote to keep
    // drawing, and this holds the way to take the vote back.
    let releaseVote: (() => void) | null = null;
    // When the newest pulse's path last got a new end, on the pulse clock.
    let lastEndAt = Number.NEGATIVE_INFINITY;

    // A move is the only way the Input learns where the pointer is, and it
    // gets none when the pointer leaves the browser window or another
    // window covers this one. Without this, the first move back would make
    // one stroke from where the pointer was to where it came back, and
    // launch a pulse along a line the pointer never crossed. So leaving the
    // canvas or losing the window's focus ends the stroke, and the next
    // move starts a new one where it lands. CursorTrail ends its stroke on
    // the same events. The pulse that was following the mouse is let go too,
    // or it would stretch across the gap to where the mouse came back. A
    // scripted stroke doesn't come from the mouse, so its pulse goes on.
    const endStroke = () => {
      previous = null;
      inside = false;
      if (!input.isScripting()) sweep.letGo();
    };

    // A move back onto the canvas starts a new stroke where it lands,
    // instead of one from wherever the mouse left. A move off it ends the
    // stroke, because a finger dragged off the canvas sends no pointerleave
    // until it lifts. A parked scene ticks only when asked, so each move on
    // the canvas asks for a frame.
    const stopMoves = input.onMove(() => {
      if (!input.isInside()) {
        if (inside) endStroke();

        return;
      }
      if (!inside) previous = input.getTarget();
      inside = true;
      scheduler.requestRender();
    });

    const canvas = shaderContext.renderer.three.domElement;

    window.addEventListener('blur', endStroke);
    canvas.addEventListener('pointerleave', endStroke);
    canvas.addEventListener('pointercancel', endStroke);

    // Nothing ticks during a pause. Resuming starts from where the mouse is
    // now, so a move made during the pause launches nothing. The pulse clock
    // stands still during a pause, so the pulse that was following the mouse
    // would still be following it. Letting it go starts the next one afresh.
    const stopPause = scheduler.onPauseChange((paused) => {
      if (paused) return;
      previous = inside ? input.getTarget() : null;
      sweep.letGo();
    });

    const gather = () => {
      const now = pulses.clock.value;

      // How long a pulse can still be drawing once the cursor lets it go:
      // the longest wait the stagger gives a strand, plus one life. Read
      // fresh each tick, because the tuning panel can change both while a
      // pulse is alive, and the shader draws with the values it has now.
      const longestLife = tuning.pulseLife.value + tuning.pulseStagger.value;

      // Take the vote back once the last pulse is over. The scheduler draws
      // one more frame after that, which shows the strands with no pulse.
      // Emptying the slots keeps them dark: without it, raising the life in
      // the tuning panel would bring a finished pulse back on a parked
      // scene, frozen where it was.
      if (releaseVote && now >= lastEndAt + longestLife) {
        pulses.clear();
        releaseVote();
        releaseVote = null;
      }

      // One stroke per tick, in CursorTrail's order: a stroke that code
      // draws beats the mouse, and the mouse beats a scrolling finger.
      const current = input.getTarget();
      const mouse = mouseStroke(inside, previous, current);
      const scripting = input.isScripting();
      const stroke = scripting ? input.getScriptedStroke() : (mouse ?? input.getPush());

      previous = inside ? current : null;

      // A script that takes over from the mouse, or hands back to it, starts
      // its stroke somewhere else. Let the old stroke's pulse go, or it would
      // stretch across the gap between the two.
      if (scripting !== wasScripting) sweep.letGo();
      wasScripting = scripting;

      const [canvasWidth, canvasHeight] = resize.get();

      // No stroke counts for a tick when the cursor didn't move, when it
      // is off the canvas, or when the canvas has no size. Under the
      // `paused` reduced-motion policy the time scale is 0, and the Ribbon
      // launches no pulse. Under the slower policy pulses stay.
      const counts =
        stroke !== null &&
        stroke.presence > 0 &&
        motion.scale() > 0 &&
        canvasWidth > 0 &&
        canvasHeight > 0;

      // The stroke in the ribbon's own space, where the shader tests it.
      const aspect = canvasWidth / canvasHeight;
      const sweepStroke = counts
        ? {
            from: strokePoint(stroke.from, aspect, angle.value),
            to: strokePoint(stroke.to, aspect, angle.value),
          }
        : null;

      // The furthest a strand gets from the center line, in shares of half
      // the width. Its place across the ribbon reaches 1 at the outer
      // strands, and the seed's shift and the wobble can push it past that.
      // Curl lifts it at a right angle to that line, by its place squared,
      // and the twist can turn the lift sideways on the canvas. Two lengths
      // at a right angle reach no further than the long side of the
      // triangle they make, which hypot() gives.
      const edge = 1 + Math.abs(tuning.spacingShift.value) + 2 * Math.abs(tuning.wobbleSize.value);
      const strandReach = Math.hypot(edge, edge * edge * Math.abs(curl.value) * CURL_LIFT);

      const step = sweep.step(sweepStroke, now, {
        // The shortest time that never runs out of slots: by the time the
        // ring of slots comes back around to one, its pulse was let go a
        // whole life ago. Any shorter and a long sweep would use every
        // slot, then leave one pulse following the cursor until a slot
        // came free, its straight path swinging around behind the cursor.
        follow: longestLife / (PULSE_SLOT_COUNT - 1),
        // A pulse the cursor let go keeps its slot for its whole life, so
        // no pulse is ever cut short.
        keep: longestLife,
        nextSlotAge: pulses.nextSlotAge(),
        // The furthest a strand gets from the axis, plus the reach, which
        // is in CSS pixels and a unit is the canvas height.
        farthest:
          Math.abs(swing.value) +
          (strandReach * Math.abs(width.value)) / 2 +
          tuning.pulseReach.value / Math.max(canvasHeight, 1),
      });

      if (!step) return;

      if (step.kind === 'start') {
        followingSlot = pulses.launch({
          x: step.to[0],
          y: step.to[1],
          fromX: step.from[0],
          fromY: step.from[1],
          kind: HOVER_PULSE,
          ...phasesNow(),
        });
      } else {
        pulses.extend(followingSlot, { x: step.to[0], y: step.to[1], ...phasesNow() });
      }

      // Either way the end of the pulse's path is new as of now, so the
      // pulse lives a whole life from here.
      lastEndAt = now;
      releaseVote ??= scheduler.setIdle(false);
    };

    // Each frame, add the time since the last frame to the pulse clock. The
    // scheduler stops ticking while the scene is paused, so the clock stops
    // with it. It counts real time and not the reduced-motion time scale,
    // so a pulse lasts as long under reduced motion as without it. This
    // runs in the `prepare` stage, before the frame draws, so the frame
    // draws the clock this tick leaves (the draw-order gotcha in
    // docs/agents/tsl.md).
    const advance = ({ delta }: SchedulerTick) => {
      pulses.clock.value += delta;
    };

    scheduler.add(advance, 'prepare');
    scheduler.add(gather);

    return () => {
      scheduler.remove(advance);
      scheduler.remove(gather);
      stopMoves();
      stopPause();
      window.removeEventListener('blur', endStroke);
      canvas.removeEventListener('pointerleave', endStroke);
      canvas.removeEventListener('pointercancel', endStroke);
      motion.dispose();
      // Turning hover pulses off ends the live ones at once. Without this
      // a still scene would park with a half-faded pulse on screen.
      pulses.clear();
      releaseVote?.();
      scheduler.requestRender();
    };
  }, [shaderContext, enabled, pulses, resize, angle, swing, width, curl, phasesNow, tuning]);
}
