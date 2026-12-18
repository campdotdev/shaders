'use client';

import { useEffect, useMemo } from 'react';

import { uniform } from 'three/tsl';

import {
  type AnimatableProp,
  type AnimatableSignal,
  isSignal,
} from '../animatable-signal/animatable-signal.js';
import { followAnimatable } from '../animatable-signal/follow-animatable.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

export type { AnimatableProp, AnimatableSignal };

export function useAnimatableUniform<T>(value: AnimatableProp<T>): ReturnType<typeof uniform<T>> {
  const shaderContext = useShaderContext();

  const uniformNode = useMemo(() => {
    const initial = isSignal(value) ? value.get() : value;

    return uniform(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () =>
      followAnimatable(
        value,
        (next) => {
          uniformNode.value = next;
        },
        shaderContext?.scheduler,
      ),
    [shaderContext, value, uniformNode],
  );

  return uniformNode;
}
