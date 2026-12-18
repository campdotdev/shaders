'use client';

import { useEffect } from 'react';

import {
  type GpuBackend,
  type ReducedMotionPolicy,
  resetRendererClock,
  type SchedulerTick,
  setReducedMotionPolicy,
  useShaderContext,
} from '@camp-dev/shaders';

const TARGET_FRAME = 2;

const QUERY_FLAG = 'visualTest';
const REDUCED_MOTION_FLAG = 'reducedMotion';
const POINTER_FLAG = 'pointer';
const PHASE_TIME_FLAG = 'phaseTime';
const VALID_POLICIES: ReducedMotionPolicy[] = ['auto', 'off', 'slow', 'paused'];

const POINTER_SETTLE_MS = 1000;

const isReducedMotionPolicy = (policyName: string): policyName is ReducedMotionPolicy =>
  (VALID_POLICIES as readonly string[]).includes(policyName);

declare global {
  interface Window {
    __shadersTestReady?: boolean;
    __shadersBackend?: GpuBackend;
    __shadersTestAwaitingPointer?: boolean;
  }
}

function useVisualTestPause(): void {
  const ctx = useShaderContext();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);

    if (params.get(QUERY_FLAG) !== '1') return;
    if (!ctx) return;

    const policyParam = params.get(REDUCED_MOTION_FLAG);
    const policy: ReducedMotionPolicy =
      policyParam !== null && isReducedMotionPolicy(policyParam) ? policyParam : 'paused';

    setReducedMotionPolicy(policy);

    const phaseTime = Number(params.get(PHASE_TIME_FLAG) ?? 0);

    ctx.scheduler.setPhaseOrigin(Number.isFinite(phaseTime) ? phaseTime : 0);

    ctx.scheduler.resume();

    const releaseAnimated = ctx.scheduler.setIdle(false);

    const awaitPointer = params.get(POINTER_FLAG) === '1';
    let pointerMovedAt: number | null = null;
    const onPointerMove = () => {
      pointerMovedAt ??= performance.now();
    };

    if (awaitPointer) {
      window.addEventListener('pointermove', onPointerMove);
      window.__shadersTestAwaitingPointer = true;
    }

    let settleTimeSeen = false;
    const settled = (now: number) => {
      if (!awaitPointer) return true;
      if (pointerMovedAt === null || now - pointerMovedAt < POINTER_SETTLE_MS) return false;
      const drawnSinceSettle = settleTimeSeen;

      settleTimeSeen = true;

      return drawnSinceSettle;
    };

    let frame = 0;
    const client = ({ now }: SchedulerTick) => {
      frame += 1;

      if (frame === 1) {
        resetRendererClock(ctx.renderer.three);
        ctx.scheduler.resetPhases();

        return;
      }

      if (frame > TARGET_FRAME && settled(now)) {
        ctx.scheduler.remove(client);
        ctx.scheduler.pause();
        window.__shadersBackend = ctx.renderer.backend;
        window.__shadersTestReady = true;
      }
    };

    ctx.scheduler.add(client);

    return () => {
      ctx.scheduler.remove(client);
      window.removeEventListener('pointermove', onPointerMove);
      if (awaitPointer) window.__shadersTestAwaitingPointer = false;
      releaseAnimated();
    };
  }, [ctx]);
}

export default function VisualTestPause(): null {
  useVisualTestPause();

  return null;
}
