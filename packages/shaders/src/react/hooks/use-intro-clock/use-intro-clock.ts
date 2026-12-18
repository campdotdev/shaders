'use client';

import { useEffect, useRef, useState } from 'react';

import { uniform } from 'three/tsl';

import {
  createReducedMotionWatcher,
  getReducedMotionTimeScale,
  type SchedulerTick,
} from '../../../engine.js';
import type { ShaderContextValue } from '../../context/shader-context.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

export const FULL_MOTION = 0.999;

const MAX_DELTA = 0.1;

function useFullMotion(scheduler: ShaderContextValue['scheduler'] | undefined): boolean {
  const [isFullMotion, setIsFullMotion] = useState(() => {
    const motion = createReducedMotionWatcher();
    const scale = motion.scale();

    motion.dispose();

    return scale >= FULL_MOTION;
  });

  useEffect(() => {
    const motion = createReducedMotionWatcher();
    const stopMotion = motion.subscribe((scale) => {
      setIsFullMotion(scale >= FULL_MOTION);
      scheduler?.requestRender();
    });

    setIsFullMotion(motion.scale() >= FULL_MOTION);

    return () => {
      stopMotion();
      motion.dispose();
    };
  }, [scheduler]);

  return isFullMotion;
}

export interface IntroClockOptions {
  intro: boolean;
  seconds: number;
}

export interface IntroClock {
  progress: ReturnType<typeof uniform<number>>;
  isPlaying: boolean;
  isFullMotion: boolean;
}

export function useIntroClock({ intro, seconds }: IntroClockOptions): IntroClock {
  const scheduler = useShaderContext()?.scheduler;
  const isFullMotion = useFullMotion(scheduler);

  const [isPlaying, setIsPlaying] = useState(() => intro && isFullMotion);

  const [progress] = useState(() => uniform(intro && isFullMotion ? 0 : 1));

  const clockRef = useRef(0);
  const landedRef = useRef(!(intro && isFullMotion));

  const introRef = useRef(intro);
  const secondsRef = useRef(seconds);

  useEffect(() => {
    introRef.current = intro;
    secondsRef.current = seconds;
  }, [intro, seconds]);

  useEffect(() => {
    if (!scheduler) return undefined;

    const timeScale = getReducedMotionTimeScale();
    const canPlay = () => introRef.current && timeScale.value >= FULL_MOTION;

    const writeProgress = () => {
      const share = Math.min(clockRef.current / secondsRef.current, 1);

      progress.value = share;
      landedRef.current = share >= 1;
      setIsPlaying(!landedRef.current);
      scheduler.requestRender();
    };

    const advance = ({ delta }: SchedulerTick) => {
      if (landedRef.current) return;

      clockRef.current = canPlay()
        ? clockRef.current + Math.min(delta, MAX_DELTA)
        : Number.POSITIVE_INFINITY;
      writeProgress();
    };

    scheduler.add(advance);

    const stopReset = scheduler.onPhaseReset((originSeconds) => {
      if (landedRef.current || !canPlay()) return;
      clockRef.current = originSeconds;
      writeProgress();
    });

    return () => {
      scheduler.remove(advance);
      stopReset();
    };
  }, [scheduler, progress]);

  return { progress, isPlaying, isFullMotion };
}
