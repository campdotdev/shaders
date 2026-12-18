'use client';

import { useEffect, useMemo, useRef } from 'react';

import { uniform } from 'three/tsl';

import { getReducedMotionTimeScale } from '../../../engine.js';
import type { SchedulerTick } from '../../../engine.js';
import { type AnimatableProp, isSignal } from '../animatable-signal/animatable-signal.js';
import { followAnimatable } from '../animatable-signal/follow-animatable.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

const MAX_DELTA = 0.1;

export function useAnimatableSpeed(
  speed: AnimatableProp<number>,
): ReturnType<typeof uniform<number>> {
  const shaderContext = useShaderContext();

  const phaseUniform = useMemo(() => uniform(0), []);

  const speedRef = useRef(isSignal(speed) ? speed.get() : speed);

  useEffect(
    () =>
      followAnimatable(
        speed,
        (next) => {
          speedRef.current = next;
        },
        shaderContext?.scheduler,
      ),
    [shaderContext, speed],
  );

  useEffect(() => {
    const scheduler = shaderContext?.scheduler;

    if (!scheduler) return undefined;

    const scale = getReducedMotionTimeScale();
    const accumulate = ({ delta }: SchedulerTick) => {
      phaseUniform.value += speedRef.current * Math.min(delta, MAX_DELTA) * scale.value;
    };

    scheduler.add(accumulate, 'prepare');

    const unsubscribeReset = scheduler.onPhaseReset((originSeconds) => {
      phaseUniform.value = speedRef.current * originSeconds;
    });

    return () => {
      scheduler.remove(accumulate);
      unsubscribeReset();
    };
  }, [shaderContext, phaseUniform]);

  return phaseUniform;
}
