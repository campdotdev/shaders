'use client';

import { useEffect, useMemo, useState } from 'react';

import { uniform } from 'three/tsl';
import { Vector2 } from 'three/webgpu';

import {
  type AnimatableSignal,
  isSignal,
  type PositionProp,
} from '../animatable-signal/animatable-signal.js';
import { type CursorSignal, useCursor } from '../use-cursor/use-cursor.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

export interface AnimatablePointOptions {
  screenOrigin?: boolean;
  cursorInitial?: readonly [number, number];
}

const CANVAS_CENTER = [0.5, 0.5] as const;

const clampToCanvas = (value: number) => Math.min(Math.max(value, 0), 1);

const pullTowardPointer = (
  cursor: CursorSignal,
  rest: readonly [number, number],
): AnimatableSignal<readonly [number, number]> => {
  const get = (): readonly [number, number] => {
    const [x, y] = cursor.get();
    const presence = cursor.presence.get();

    return [
      rest[0] + (clampToCanvas(x) - rest[0]) * presence,
      rest[1] + (clampToCanvas(y) - rest[1]) * presence,
    ];
  };

  return {
    get,
    on: (_event, listener) => {
      const emit = () => listener(get());
      const stopPosition = cursor.on('change', emit);
      const stopPresence = cursor.presence.on('change', emit);

      return () => {
        stopPosition();
        stopPresence();
      };
    },
  };
};

export function useAnimatablePoint(
  value: PositionProp,
  options?: AnimatablePointOptions,
): ReturnType<typeof uniform<Vector2>> {
  const shaderContext = useShaderContext();
  const scheduler = shaderContext?.scheduler;
  const screenOrigin = options?.screenOrigin ?? false;
  const [cursorInitial] = useState(() => options?.cursorInitial ?? CANVAS_CENTER);

  const followsCursor = value === 'cursor';
  const cursor = useCursor({
    enabled: followsCursor && shaderContext !== null,
    initial: cursorInitial,
  });
  const cursorPoint = useMemo(
    () => pullTowardPointer(cursor, cursorInitial),
    [cursor, cursorInitial],
  );

  const pair = followsCursor ? cursorPoint : value;
  const signal = isSignal(pair) ? pair : null;
  const [staticX, staticY] = isSignal(pair) ? [0, 0] : pair;

  const pointVec = useMemo(() => {
    const initial = isSignal(pair) ? pair.get() : pair;

    return new Vector2(initial[0], screenOrigin ? 1 - initial[1] : initial[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const uniformNode = useMemo(() => uniform(pointVec), [pointVec]);

  useEffect(() => {
    const write = (next: readonly [number, number]) => {
      pointVec.set(next[0], screenOrigin ? 1 - next[1] : next[1]);
      scheduler?.requestRender();
    };

    if (signal) {
      write(signal.get());

      return signal.on('change', write);
    }
    write([staticX, staticY]);

    return undefined;
  }, [scheduler, signal, staticX, staticY, pointVec, screenOrigin]);

  return uniformNode;
}
