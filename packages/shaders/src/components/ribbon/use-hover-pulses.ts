'use client';

import { useEffect } from 'react';

import {
  createReducedMotionWatcher,
  type PushStroke,
  type SchedulerTick,
  type Vector2,
} from '../../engine.js';
import { CURL_LIFT, SPACING_SHIFT, WOBBLE_SIZE } from '../../primitives/strand/ribbon-path.js';
import type { ResizeSignal } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { createHoverSweep, strokePoint } from './launch.js';
import {
  HOVER_PULSE,
  PULSE_LIFE,
  PULSE_REACH,
  PULSE_SLOT_COUNT,
  PULSE_STAGGER,
  type PulseSlots,
} from './pulses.js';

const LONGEST_LIFE = PULSE_LIFE + PULSE_STAGGER;

const STRAND_EDGE = 1 + SPACING_SHIFT + 2 * WOBBLE_SIZE;

interface Live {
  value: number;
}

export interface HoverPulseInputs {
  enabled: boolean;
  pulses: PulseSlots;
  resize: ResizeSignal;
  angle: Live;
  swing: Live;
  width: Live;
  curl: Live;
  phasesNow: () => { driftPhase: number; twistPhase: number };
}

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
}: HoverPulseInputs): void {
  const shaderContext = useShaderContext();

  useEffect(() => {
    if (!shaderContext || !enabled) return undefined;

    const { scheduler } = shaderContext;
    const input = shaderContext.getCursorInput();
    const motion = createReducedMotionWatcher();
    const sweep = createHoverSweep();
    let followingSlot = 0;

    let previous: Vector2 | null = null;
    let inside = false;
    let wasScripting = false;

    let releaseVote: (() => void) | null = null;
    let lastEndAt = Number.NEGATIVE_INFINITY;

    const endStroke = () => {
      previous = null;
      inside = false;
      if (!input.isScripting()) sweep.letGo();
    };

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

    const stopPause = scheduler.onPauseChange((paused) => {
      if (paused) return;
      previous = inside ? input.getTarget() : null;
      sweep.letGo();
    });

    const gather = () => {
      const now = pulses.clock.value;

      if (releaseVote && now >= lastEndAt + LONGEST_LIFE) {
        pulses.clear();
        releaseVote();
        releaseVote = null;
      }

      const current = input.getTarget();
      const mouse = mouseStroke(inside, previous, current);
      const scripting = input.isScripting();
      const stroke = scripting ? input.getScriptedStroke() : (mouse ?? input.getPush());

      previous = inside ? current : null;

      if (scripting !== wasScripting) sweep.letGo();
      wasScripting = scripting;

      const [canvasWidth, canvasHeight] = resize.get();

      const counts =
        stroke !== null &&
        stroke.presence > 0 &&
        motion.scale() > 0 &&
        canvasWidth > 0 &&
        canvasHeight > 0;

      const aspect = canvasWidth / canvasHeight;
      const sweepStroke = counts
        ? {
            from: strokePoint(stroke.from, aspect, angle.value),
            to: strokePoint(stroke.to, aspect, angle.value),
          }
        : null;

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

      lastEndAt = now;
      releaseVote ??= scheduler.setIdle(false);
    };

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
      pulses.clear();
      releaseVote?.();
      scheduler.requestRender();
    };
  }, [shaderContext, enabled, pulses, resize, angle, swing, width, curl, phasesNow]);
}
