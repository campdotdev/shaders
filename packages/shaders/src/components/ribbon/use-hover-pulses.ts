'use client';

import { useEffect, useRef } from 'react';

import {
  createReducedMotionWatcher,
  type PushStroke,
  type SchedulerTick,
  type Vector2,
} from '../../engine.js';
import { readStroke } from '../../inputs/cursor-input/read-stroke.js';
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

const LONGEST_LIFE = PULSE_LIFE + PULSE_STAGGER;

const CHARGE_MS = 600;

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

function shakePhase(seconds: number) {
  const duration = CHARGE_MS / 1000;
  const ramp = Math.min(seconds, duration);
  const average = START_HZ + (MAX_HZ - START_HZ) * 0.5 * (ramp / duration);

  return 2 * Math.PI * (ramp * average + (seconds - ramp) * MAX_HZ);
}

const STRAND_EDGE = 1 + SPACING_SHIFT + 2 * WOBBLE_SIZE;

interface Live {
  value: number;
}

export interface HoverPulseInputs {
  enabled: boolean;
  pressEnabled?: boolean;
  pulses: PulseSlots;
  resize: ResizeSignal;
  angle: Live;
  swing: Live;
  width: Live;
  curl: Live;
  phasesNow: () => { driftPhase: number; twistPhase: number };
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
  const pressState = useRef<{
    held: HeldPress | null;
    pending: Array<{ point: Vector2; strength: number }>;
  }>({ held: null, pending: [] });

  useEffect(() => {
    const press = pressState.current;

    pulses.pressEnabled = pressEnabled;
    if (pressEnabled) shaderContext?.scheduler.requestRender();

    return () => {
      press.held = null;
      press.pending.length = 0;
      pulses.charge.value.set(0, 0, 0, 0);
    };
  }, [pressEnabled, presses, pulses, shaderContext]);

  useEffect(() => {
    if (!shaderContext) return undefined;

    if (!enabled && !pressEnabled) {
      pulses.clear();

      return undefined;
    }
    if (!enabled) pulses.clear(HOVER_PULSE);
    if (!pressEnabled) pulses.clear(PRESS_PULSE);

    const press = pressState.current;
    const { pending } = press;
    const { scheduler } = shaderContext;
    const input = enabled ? shaderContext.getCursorInput() : null;
    const motion = createReducedMotionWatcher();
    const sweep = createHoverSweep();
    let followingSlot = 0;

    let previous: Vector2 | null = null;
    let inside = false;
    let wasScripting = input?.isScripting() ?? false;

    const { hasLivePulse } = pulses;
    let releaseVote = hasLivePulse() ? scheduler.setIdle(false) : null;

    const endStroke = () => {
      previous = null;
      inside = false;
      if (input && !input.isScripting()) sweep.letGo();
    };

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
      if (pending.length === PULSE_SLOT_COUNT) pending.shift();
      pending.push({ point, strength });
      scheduler.requestRender();
    });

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

    const toSweepStroke = (
      stroke: PushStroke | null,
      canvasWidth: number,
      canvasHeight: number,
    ) => {
      const counts =
        stroke !== null &&
        stroke.presence > 0 &&
        motion.scale() > 0 &&
        canvasWidth > 0 &&
        canvasHeight > 0;

      if (!counts) return null;

      const aspect = canvasWidth / canvasHeight;

      return {
        from: strokePoint(stroke.from, aspect, angle.value),
        to: strokePoint(stroke.to, aspect, angle.value),
      };
    };

    const advanceSweep = (stroke: PushStroke | null, now: number) => {
      const [canvasWidth, canvasHeight] = resize.get();

      const sweepStroke = toSweepStroke(stroke, canvasWidth, canvasHeight);

      const strandReach = Math.hypot(
        STRAND_EDGE,
        STRAND_EDGE * STRAND_EDGE * Math.abs(curl.value) * CURL_LIFT,
      );

      const step = sweep.step(sweepStroke, now, {
        follow: LONGEST_LIFE / (PULSE_SLOT_COUNT - 1),
        keep: LONGEST_LIFE,
        nextSlotAge: pulses.nextSlotAge(),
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

      releaseVote ??= scheduler.setIdle(false);
    };

    const gather = () => {
      const now = pulses.clock.value;

      if (releaseVote && !press.held && !hasLivePulse()) clearPulses();

      if (!input) return;

      const scripting = input.isScripting();

      if (scripting !== wasScripting) sweep.letGo();
      wasScripting = scripting;

      const current = inside ? input.getTarget() : null;
      const stroke = readStroke(input, previous, current);

      previous = current;
      if (press.held) return;
      advanceSweep(stroke, now);
    };

    const updateCharge = (held: HeldPress, canvasWidth: number, canvasHeight: number) => {
      const [x, y] = strokePoint(held.point, canvasWidth / canvasHeight, angle.value);
      const elapsed = performance.now() - held.startedAt;
      const progress = strengthOf(elapsed);
      const phase = shakePhase(elapsed / 1000);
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

    const advance = ({ delta }: SchedulerTick) => {
      pulses.clock.value += delta;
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
