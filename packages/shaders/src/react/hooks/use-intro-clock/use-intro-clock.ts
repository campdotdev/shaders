'use client';

// The clock behind a Source's intro (ADR 0007): how far through its intro a
// Source is, as a uniform that runs 0 to 1. Swells and the Ribbon both call
// it, and each builds its own intro from the number. It is a clock, not a
// tween: it knows nothing about what an intro looks like. Internal to the
// package, so the hooks barrel leaves it out.
import { useEffect, useRef, useState } from 'react';

import { uniform } from 'three/tsl';

import {
  createReducedMotionWatcher,
  getReducedMotionTimeScale,
  type SchedulerTick,
} from '../../../engine.js';
import type { ShaderContextValue } from '../../context/shader-context.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

/**
 * The reduced-motion time scale counts as full motion only at 1. This sits
 * just under 1, so a shader's `step(FULL_MOTION, timeScale)` reads 1 exactly
 * as on and any lower scale as off.
 */
export const FULL_MOTION = 0.999;

// The longest slice of time one tick may add to the clock, in seconds, as
// in useAnimatableSpeed: a tick after a long stall would otherwise jump the
// intro straight to its end. Normal frames, 16 to 33 ms, never come near it.
const MAX_DELTA = 0.1;

/**
 * Whether the reduced-motion policy allows full motion. Kept current as the
 * policy changes, and each change asks for a frame: a shader reads the
 * engine's shared time-scale uniform, which the engine updates without
 * asking for one, so a parked scene would keep the old picture on screen
 * (the bare-uniform-write gotcha in docs/agents/tsl.md).
 */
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

    // A watcher reports changes only, so seed from this one's scale: the
    // policy can change after the render read it and before this effect
    // runs, such as from another component's layout effect.
    setIsFullMotion(motion.scale() >= FULL_MOTION);

    return () => {
      stopMotion();
      motion.dispose();
    };
  }, [scheduler]);

  return isFullMotion;
}

export interface IntroClockOptions {
  /** The Source's `intro` prop. `false` starts on the finished state. */
  intro: boolean;
  /** How long the intro takes, in seconds. Read fresh on each tick. */
  seconds: number;
}

export interface IntroClock {
  /** How far through the intro the Source is, from 0 to 1. 1 is the finished state. */
  progress: ReturnType<typeof uniform<number>>;
  /** Whether the intro is still playing, for the Source's idle vote. */
  isPlaying: boolean;
  /** Whether the reduced-motion policy allows full motion, the only scale an intro plays at. */
  isFullMotion: boolean;
}

/**
 * A Source's intro clock. It plays once per mount. A scheduler client sums
 * each tick's seconds into the clock and asks for the next frame until the
 * clock lands on 1, as CursorTrail does while its trail fades. Once landed
 * it stays landed, so a prop change, the intro switched off and on, a
 * resumed scene, or a later phase reset never replays it.
 *
 * A phase reset before the intro lands starts the clock over from the
 * reset's origin. The scene resets at its first frame with content, so the
 * intro starts there and the renderer's start-up time doesn't eat into it.
 * The visual-test harness resets the same way. A Source that mounts into a
 * scene already drawing gets no reset and starts its intro at mount.
 *
 * The intro lands at once when `intro` is off, and whenever the
 * reduced-motion time scale isn't 1, as under the `paused` policy posters
 * and visual tests use and the slow policy's 0.3x. The client reads the
 * engine's time scale on each tick rather than `isFullMotion`, which only
 * catches up on the next render. A Source's shader should hold its finished
 * state below full motion on its own too, so the first frame is right
 * before this client's first tick.
 */
export function useIntroClock({ intro, seconds }: IntroClockOptions): IntroClock {
  const scheduler = useShaderContext()?.scheduler;
  const isFullMotion = useFullMotion(scheduler);

  const [isPlaying, setIsPlaying] = useState(() => intro && isFullMotion);

  // Created once, so the material that captures it never rebuilds. It starts
  // at 1, the finished state, unless the intro is about to play.
  const [progress] = useState(() => uniform(intro && isFullMotion ? 0 : 1));

  // The clock's seconds, and whether it has landed, read and written by the
  // scheduler client below between renders.
  const clockRef = useRef(0);
  const landedRef = useRef(!(intro && isFullMotion));

  // The props as of the last render, read fresh by the client on each tick.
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

    // Writes the clock's share of the intro into the uniform, lands the
    // intro once it reaches 1, and asks for a frame to show it. The scene
    // draws before its children's clients each frame, so a value written
    // on a tick shows on the next frame, and a parked scene would never
    // draw it at all (the bare-uniform-write gotcha in docs/agents/tsl.md).
    // That holds on the landing tick too, which draws the finished state.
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

    // A reset starts an intro that hasn't landed over from the origin. One
    // that can't play now is left for the next tick to land.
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
