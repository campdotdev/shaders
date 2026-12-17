'use client';

// A press launches light from one point across all strands. Hover follows
// a cursor stroke and lights only the strands it crossed. Both use one
// clock and keep a parked scene drawing until the last pulse fades.
import { useEffect, useRef } from 'react';

import {
  createReducedMotionWatcher,
  type PushStroke,
  type SchedulerTick,
  type Vector2,
} from '../../engine.js';
import { CURL_LIFT, SPACING_SHIFT, WOBBLE_SIZE } from '../../primitives/strand/ribbon-path.js';
import { usePressInput } from '../../react/hooks/use-press/use-press.js';
import type { ResizeSignal } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { createHoverSweep, strokePoint } from './launch.js';
import {
  HOVER_PULSE,
  PRESS_PULSE,
  PULSE_LIFE,
  PULSE_REACH,
  PULSE_SLOT_COUNT,
  PULSE_STAGGER,
  type PulseSlots,
} from './pulses.js';

// How long a pulse can still be drawing once the cursor lets it go: the
// longest wait the stagger gives a strand, plus one life.
const LONGEST_LIFE = PULSE_LIFE + PULSE_STAGGER;

// A stationary hold reaches full strength in milliseconds. Use wall time
// so even a press and release between two frames get the right duration.
const CHARGE_MS = 600;

// The shake rises from 2 to 14 cycles per second over the same interval
// as the growth. Cap the displacement in CSS pixels at every canvas size.
const START_HZ = 2;
const MAX_HZ = 14;
const SHAKE_PX = 3;

interface HeldPress {
  point: Vector2;
  startedAt: number;
}

function strengthOf(elapsedMs: number) {
  return Math.min(1, elapsedMs / CHARGE_MS);
}

// Integrate the rising frequency so the shake stays continuous when
// the charge fills. After that point it runs at the maximum frequency.
// Slightly different rates on the two axes keep the point from circling.
function shakePhase(seconds: number) {
  const duration = CHARGE_MS / 1000;
  const ramp = Math.min(seconds, duration);
  const average = START_HZ + (MAX_HZ - START_HZ) * 0.5 * (ramp / duration);

  return 2 * Math.PI * (ramp * average + (seconds - ramp) * MAX_HZ);
}

// The furthest a strand gets from the ribbon's center line before any curl,
// in shares of half the width. Its place across the ribbon reaches 1 at the
// outer strands, and the seed's shift and the wobble can push it past that.
const STRAND_EDGE = 1 + SPACING_SHIFT + 2 * WOBBLE_SIZE;

/** A uniform's current value, which is all this file reads of one. */
interface Live {
  value: number;
}

export interface HoverPulseInputs {
  /** Whether hover pulses are on: the Ribbon's `hoverPulse` prop. */
  enabled: boolean;
  /** Whether a press anywhere on the canvas launches a pulse. */
  pressEnabled?: boolean;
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
}

// The mouse's move since the last tick, or null when it didn't move or
// isn't on the canvas. CursorTrail reads the mouse the same way.
function mouseStroke(inside: boolean, from: Vector2 | null, to: Vector2 | null): PushStroke | null {
  if (!inside || !from || !to) return null;

  return to[0] === from[0] && to[1] === from[1] ? null : { from, to, presence: 1 };
}

export function useHoverPulses({
  enabled,
  pressEnabled = false,
  pulses,
  resize,
  angle,
  swing,
  width,
  curl,
  phasesNow,
}: HoverPulseInputs): void {
  const shaderContext = useShaderContext();
  const presses = usePressInput(pressEnabled);
  // Changing hover reinstalls the scheduler callbacks. Keep the charge
  // and the presses waiting for a frame for as long as the Input stays.
  const pressState = useRef<{
    held: HeldPress | null;
    pending: Array<{ point: Vector2; strength: number }>;
  }>({ held: null, pending: [] });

  useEffect(() => {
    const press = pressState.current;

    // A parked ribbon needs a draw to prepare newly enabled orbs.
    pulses.pressEnabled = pressEnabled;
    if (pressEnabled) shaderContext?.scheduler.requestRender();

    return () => {
      press.held = null;
      press.pending.length = 0;
      pulses.charge.value.set(0, 0, 0, 0);
    };
  }, [pressEnabled, presses, pulses, shaderContext]);

  // Created, driven, and disposed in one effect, so a Strict Mode remount
  // starts fresh (the Strict Mode gotcha in docs/agents/tsl.md).
  useEffect(() => {
    if (!shaderContext) return undefined;

    if (!enabled && !pressEnabled) {
      pulses.clear();

      return undefined;
    }
    // Keep the other input's pulses alive when one prop switches off.
    if (!enabled) pulses.clear(HOVER_PULSE);
    if (!pressEnabled) pulses.clear(PRESS_PULSE);

    const press = pressState.current;
    const { pending } = press;
    const { scheduler } = shaderContext;
    // Asking for the Input is what attaches the scene's pointer listener,
    // so it happens only here, with hover pulses on. The Input adds its own
    // tick when it is created, ahead of the client added below, so each
    // tick reads the stroke the Input just worked out.
    const input = enabled ? shaderContext.getCursorInput() : null;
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
    const { hasLivePulse } = pulses;
    let releaseVote = hasLivePulse() ? scheduler.setIdle(false) : null;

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
      if (input && !input.isScripting()) sweep.letGo();
    };

    // A move back onto the canvas starts a new stroke where it lands,
    // instead of one from wherever the mouse left. A move off it ends the
    // stroke, because a finger dragged off the canvas sends no pointerleave
    // until it lifts. A parked scene ticks only when asked, so each move on
    // the canvas asks for a frame.
    const stopMoves = input?.onMove(() => {
      if (!input.isInside()) {
        if (inside) endStroke();

        return;
      }
      if (!inside) previous = input.getTarget();
      inside = true;
      scheduler.requestRender();
    });

    const canvas = shaderContext.renderer.three.domElement;

    if (input) {
      window.addEventListener('blur', endStroke);
      canvas.addEventListener('pointerleave', endStroke);
      canvas.addEventListener('pointercancel', endStroke);
    }

    // A parked scene's next delta includes the idle interval. Wait until
    // the clock has advanced to stamp each launch, or a press after a
    // long rest could already be older than its lifetime at the first draw.
    const dropHold = () => {
      press.held = null;
      pulses.charge.value.set(0, 0, 0, 0);
    };
    const stopPresses = presses?.onGesture((gesture) => {
      if (gesture.type === 'cancel' || motion.scale() === 0) {
        dropHold();

        return;
      }
      const point: Vector2 = [gesture.point.x, gesture.point.y];

      if (gesture.type === 'start') {
        sweep.letGo();
        press.held = { point, startedAt: performance.now() };
        scheduler.requestRender();

        return;
      }
      if (gesture.type === 'move') {
        if (press.held) press.held.point = point;

        return;
      }
      let strength = 0;

      if (gesture.type === 'release') {
        if (!press.held) return;
        strength = strengthOf(performance.now() - press.held.startedAt);
        dropHold();
      }
      // Scripted presses bypass the hold and leave a physical hold intact.
      if (pending.length === PULSE_SLOT_COUNT) pending.shift();
      pending.push({ point, strength });
      scheduler.requestRender();
    });

    // Nothing ticks during a pause. Resuming starts from where the mouse is
    // now, so a move made during the pause launches nothing. The pulse clock
    // stands still during a pause, so the pulse that was following the mouse
    // would still be following it. Letting it go starts the next one afresh.
    const stopPause = scheduler.onPauseChange((paused) => {
      pending.length = 0;
      dropHold();
      if (paused || !input) return;
      previous = inside ? input.getTarget() : null;
      sweep.letGo();
    });

    const clearPulses = () => {
      if (!releaseVote && !press.held && pending.length === 0) return;

      dropHold();
      pending.length = 0;
      sweep.letGo();
      pulses.clear();
      releaseVote?.();
      releaseVote = null;
    };

    const gather = () => {
      const now = pulses.clock.value;

      // The scheduler draws one last frame after the vote ends, which
      // shows the strands with no pulse.
      if (releaseVote && !press.held && !hasLivePulse()) clearPulses();

      if (!input) return;

      // One stroke per tick, in CursorTrail's order: a stroke that code
      // draws beats the mouse, and the mouse beats a scrolling finger.
      const current = input.getTarget();
      const mouse = mouseStroke(inside, previous, current);
      const scripting = input.isScripting();
      const stroke = scripting ? input.getScriptedStroke() : (mouse ?? input.getPush());

      previous = inside ? current : null;
      // Dragging positions the charge. Resume hover from the new position.
      if (press.held) return;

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
      // the width. Curl lifts a strand at a right angle to the line across
      // the ribbon, by its place squared, and the twist can turn the lift
      // sideways on the canvas. Two lengths at a right angle reach no
      // further than the long side of the triangle they make, which
      // hypot() gives.
      const strandReach = Math.hypot(
        STRAND_EDGE,
        STRAND_EDGE * STRAND_EDGE * Math.abs(curl.value) * CURL_LIFT,
      );

      const step = sweep.step(sweepStroke, now, {
        // Leave enough time between hover launches for a continuous
        // sweep to fit in the slots. If presses occupy some of them, the
        // current hover follows the cursor until another slot frees up.
        follow: LONGEST_LIFE / (PULSE_SLOT_COUNT - 1),
        // Hover never cuts a live pulse short. Only a press can do that.
        keep: LONGEST_LIFE,
        nextSlotAge: pulses.nextSlotAge(),
        // The furthest a strand gets from the axis, plus the reach, which
        // is in CSS pixels and a unit is the canvas height.
        farthest:
          Math.abs(swing.value) +
          (strandReach * Math.abs(width.value)) / 2 +
          PULSE_REACH / Math.max(canvasHeight, 1),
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
      releaseVote ??= scheduler.setIdle(false);
    };

    // Keep the charge at the pointer as the canvas resizes or turns.
    const updateCharge = (held: HeldPress, canvasWidth: number, canvasHeight: number) => {
      const [x, y] = strokePoint(held.point, canvasWidth / canvasHeight, angle.value);
      const elapsed = performance.now() - held.startedAt;
      const progress = strengthOf(elapsed);
      const phase = shakePhase(elapsed / 1000);
      // Keep the charge still under reduced motion. The two sine
      // offsets together stay inside the chosen radius.
      const radius = motion.scale() < 1 ? 0 : (SHAKE_PX * progress * progress) / canvasHeight;
      const dx = Math.sin(phase) * radius * 0.8;
      const dy = Math.sin(phase * 0.79) * radius * 0.6;

      pulses.charge.value.set(x + dx, y + dy, progress, 1);
    };

    const launchPending = (aspect: number) => {
      for (const { point, strength } of pending) {
        const [x, y] = strokePoint(point, aspect, angle.value);
        const slot = pulses.launch({
          x,
          y,
          fromX: x,
          fromY: y,
          kind: PRESS_PULSE,
          strength,
          ...phasesNow(),
        });

        if (slot === followingSlot) sweep.letGo();
      }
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
      // A scene pause freezes the clock. The paused motion policy clears
      // the light before this draw, even if it changed after a press.
      if (motion.scale() === 0) {
        clearPulses();

        return;
      }
      if (!press.held && !pending.length) return;
      const [canvasWidth, canvasHeight] = resize.get();

      if (canvasWidth > 0 && canvasHeight > 0) {
        if (press.held) updateCharge(press.held, canvasWidth, canvasHeight);
        launchPending(canvasWidth / canvasHeight);
        releaseVote ??= scheduler.setIdle(false);
      }
      pending.length = 0;
    };

    scheduler.add(advance, 'prepare');
    scheduler.add(gather);

    return () => {
      scheduler.remove(advance);
      scheduler.remove(gather);
      stopMoves?.();
      stopPresses?.();
      stopPause();
      window.removeEventListener('blur', endStroke);
      canvas.removeEventListener('pointerleave', endStroke);
      canvas.removeEventListener('pointercancel', endStroke);
      motion.dispose();
      // If a prop changed, the next setup keeps the still-enabled pulses
      // and takes a fresh vote. Redraw even if both props are now off.
      releaseVote?.();
      scheduler.requestRender();
    };
  }, [
    shaderContext,
    enabled,
    pressEnabled,
    presses,
    pulses,
    resize,
    angle,
    swing,
    width,
    curl,
    phasesNow,
  ]);
}
