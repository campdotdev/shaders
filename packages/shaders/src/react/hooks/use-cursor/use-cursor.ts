'use client';

import { useEffect, useRef, useState } from 'react';

import {
  CursorInput,
  type CursorInputOptions,
  type PushStroke,
  type Vector2,
} from '../../../engine.js';
import { createSignal } from '../../../inputs/create-signal.js';
import { POSITION_SETTLE_THRESHOLD } from '../../../inputs/cursor-input/cursor-input.js';
import { Smoother } from '../../../inputs/cursor-input/smoother.js';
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

const PRESENCE_SMOOTHING = 0.63;

const PRESENCE_SETTLE_THRESHOLD = 1e-3;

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

    const position = new Smoother(opts.initial ?? CANVAS_CENTER, {
      smoothing: opts.smoothing ?? 0.1,
      settleThreshold: POSITION_SETTLE_THRESHOLD,
    });
    const presence = new Smoother([0], {
      smoothing: PRESENCE_SMOOTHING,
      settleThreshold: PRESENCE_SETTLE_THRESHOLD,
    });
    const readPosition = (): Vector2 => {
      const [x, y] = position.get();

      return [x ?? 0, y ?? 0];
    };
    const readPresence = () => presence.get()[0] ?? 0;
    const positionChannel = createSignal<Vector2>(readPosition);
    const presenceChannel = createSignal<number>(readPresence);

    const followTarget = (): boolean => {
      const pointer = input.getTarget();

      if (pointer === null) return false;
      position.setTarget(pointer);
      presence.setTarget([input.isInside() ? 1 : 0]);

      return true;
    };

    let wakeTickPending = false;
    let cursorBurstActive = false;
    let untickedTarget = false;

    const wake = () => {
      if (!cursorBurstActive && scheduler?.idle === true) wakeTickPending = true;
      scheduler?.requestRender();
      cursorBurstActive = true;
      untickedTarget = true;
    };

    if (followTarget()) wake();

    const unsubscribeMove = input.onMove(() => {
      followTarget();
      wake();
      onMoveRef.current?.();
    });

    const tick = (delta: number) => {
      const afterIdle = wakeTickPending;

      wakeTickPending = false;
      if (delta > 0) untickedTarget = false;
      const positionMoved = position.tick(delta, afterIdle);
      const presenceMoved = presence.tick(delta, afterIdle);

      if (positionMoved) {
        const snapshot = readPosition();

        for (const listener of positionChannel.listeners) listener(snapshot);
      }
      if (presenceMoved) {
        const snapshot = readPresence();

        for (const listener of presenceChannel.listeners) listener(snapshot);
      }
      cursorBurstActive = positionMoved || presenceMoved || untickedTarget;
      if (cursorBurstActive) scheduler?.requestRender();
    };

    setSignal({
      ...positionChannel.signal,
      presence: presenceChannel.signal,
      getPush: () => input.getPush(),
      getScriptedStroke: () => input.getScriptedStroke(),
      isScripting: () => input.isScripting(),
    });

    let detach: () => void = noop;

    if (scheduler) {
      const schedulerTickHandler = ({ delta }: { delta: number }) => tick(delta);

      scheduler.add(schedulerTickHandler);
      detach = () => scheduler.remove(schedulerTickHandler);
    } else {
      let animationFrameId: number | null = null;
      let lastNow = performance.now();
      const loop = (now: number) => {
        const delta = (now - lastNow) / 1000;

        lastNow = now;
        tick(delta);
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
      positionChannel.listeners.clear();
      presenceChannel.listeners.clear();
      setSignal(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shaderContext, enabled, element, target]);

  return enabled ? (signal ?? stubSignal) : stubSignal;
}
