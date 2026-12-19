'use client';

import { useEffect, useRef, useState } from 'react';

import {
  CursorInput,
  type CursorInputOptions,
  type PushStroke,
  type Vector2,
} from '../../../engine.js';
import { createCursorFollower } from '../../../inputs/cursor-input/cursor-follower.js';
import type { AnimatableSignal } from '../animatable-signal/animatable-signal.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

export interface CursorOptions extends CursorInputOptions {
  enabled?: boolean;
  onMove?: () => void;
}

export interface CursorSignal extends AnimatableSignal<Vector2> {
  presence: AnimatableSignal<number>;
  getPush: () => PushStroke | null;
  getScriptedStroke: () => PushStroke | null;
  isScripting: () => boolean;
}

const createStubSignal = (initial: Vector2): CursorSignal => ({
  get: () => initial,
  on: () => () => undefined,
  presence: {
    get: () => 0,
    on: () => () => undefined,
  },
  getPush: () => null,
  getScriptedStroke: () => null,
  isScripting: () => false,
});

const noop = () => undefined;

const CANVAS_CENTER: Vector2 = [0.5, 0.5];

export function useCursor(opts: CursorOptions = {}): CursorSignal {
  const shaderContext = useShaderContext();
  const [signal, setSignal] = useState<CursorSignal | null>(null);
  const [stubSignal] = useState(() => createStubSignal(opts.initial ?? CANVAS_CENTER));
  const onMoveRef = useRef(opts.onMove);
  const { enabled = true, element, target } = opts;

  useEffect(() => {
    onMoveRef.current = opts.onMove;
  }, [opts.onMove]);

  useEffect(() => {
    if (!enabled) return undefined;

    const canvas = shaderContext?.renderer.three.domElement;
    const canvasElement = canvas instanceof HTMLElement ? canvas : undefined;
    const usePrivateInput = element !== undefined || target !== undefined || !shaderContext;
    const input = usePrivateInput
      ? new CursorInput({ element: element ?? canvasElement, target })
      : shaderContext.getCursorInput();
    const scheduler = shaderContext?.scheduler;

    const follower = createCursorFollower({
      initial: opts.initial ?? CANVAS_CENTER,
      smoothing: opts.smoothing ?? 0.1,
      host: scheduler,
    });

    const followPointer = () => {
      const pointer = input.getTarget();

      if (pointer !== null) follower.follow(pointer, input.isInside());
    };

    followPointer();

    const unsubscribeMove = input.onMove(() => {
      followPointer();
      onMoveRef.current?.();
    });

    setSignal({
      ...follower.position,
      presence: follower.presence,
      getPush: () => input.getPush(),
      getScriptedStroke: () => input.getScriptedStroke(),
      isScripting: () => input.isScripting(),
    });

    let detach: () => void = noop;

    if (scheduler) {
      const schedulerTickHandler = ({ delta }: { delta: number }) => follower.tick(delta);

      scheduler.add(schedulerTickHandler);
      detach = () => scheduler.remove(schedulerTickHandler);
    } else {
      let animationFrameId: number | null = null;
      let lastNow = performance.now();
      const loop = (now: number) => {
        const delta = (now - lastNow) / 1000;

        lastNow = now;
        follower.tick(delta);
        animationFrameId = requestAnimationFrame(loop);
      };

      // react-doctor-disable-next-line react-doctor/effect-raf-loop-needs-cancel
      animationFrameId = requestAnimationFrame(loop);
      detach = () => {
        if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
      };
    }

    return () => {
      detach();
      unsubscribeMove();
      if (usePrivateInput) input.dispose();
      follower.dispose();
      setSignal(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shaderContext, enabled, element, target]);

  return enabled ? (signal ?? stubSignal) : stubSignal;
}
