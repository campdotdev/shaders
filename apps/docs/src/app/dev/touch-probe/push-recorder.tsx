'use client';

import { useEffect, useRef } from 'react';

import { useShaderContext } from '@camp-dev/shaders';

export type PushPhase = 'idle' | 'down' | 'fling' | 'pinch';

export interface PushContactRecord {
  index: number;
  phases: Array<{ phase: PushPhase; at: number }>;
  travelDown: number;
  travelFling: number;
  pushFrames: number;
  maxPush: number;
  fingerDrift: number;
  pointerCancel: boolean;
}

interface PushRecorderProps {
  onPhaseChange: (phase: PushPhase) => void;
  onContact: (record: PushContactRecord) => void;
  onInputPush: (event: 'start' | 'end') => void;
}

const createRecord = (index: number): PushContactRecord => ({
  index,
  phases: [],
  travelDown: 0,
  travelFling: 0,
  pushFrames: 0,
  maxPush: 0,
  fingerDrift: 0,
  pointerCancel: false,
});

export function PushRecorder({ onPhaseChange, onContact, onInputPush }: PushRecorderProps) {
  const shaderContext = useShaderContext();
  const onPhaseChangeRef = useRef(onPhaseChange);
  const onContactRef = useRef(onContact);
  const onInputPushRef = useRef(onInputPush);
  const contactCountRef = useRef(0);

  useEffect(() => {
    onPhaseChangeRef.current = onPhaseChange;
    onContactRef.current = onContact;
    onInputPushRef.current = onInputPush;
  }, [onPhaseChange, onContact, onInputPush]);

  useEffect(() => {
    const canvas = shaderContext?.renderer.three.domElement;

    if (!shaderContext || !(canvas instanceof HTMLCanvasElement)) return undefined;
    const input = shaderContext.getCursorInput();
    const { scheduler } = shaderContext;

    let record: PushContactRecord | null = null;
    let phase: PushPhase = 'idle';
    let startTime = 0;
    let previousRect: { left: number; top: number } | null = null;

    const enter = (next: PushPhase) => {
      if (next === phase) return;
      phase = next;
      record?.phases.push({ phase: next, at: Math.round(performance.now() - startTime) });
      onPhaseChangeRef.current(next);
    };

    const close = () => {
      enter('idle');
      if (record) onContactRef.current(record);
      record = null;
    };

    const open = () => {
      contactCountRef.current += 1;
      record = createRecord(contactCountRef.current);
      startTime = performance.now();
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 1 && phase === 'fling') close();
      if (!record) open();
      enter(event.touches.length > 1 ? 'pinch' : 'down');
    };

    const handleAnyTouchStart = (event: TouchEvent) => {
      if (event.touches.length > 1 && phase === 'down') enter('pinch');
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (event.touches.length > 0) return;
      if (phase === 'down') enter('fling');
      if (phase === 'pinch') close();
    };

    const handlePointerCancel = (event: PointerEvent) => {
      if (event.pointerType === 'touch' && record) record.pointerCancel = true;
    };

    const recordFrame = () => {
      const rect = canvas.getBoundingClientRect();
      const canvasX = previousRect ? rect.left - previousRect.left : 0;
      const canvasY = previousRect ? rect.top - previousRect.top : 0;

      previousRect = { left: rect.left, top: rect.top };
      if (!record) return;
      const travel = Math.hypot(canvasX, canvasY);

      if (phase === 'down') record.travelDown += travel;
      if (phase === 'fling') record.travelFling += travel;

      const push = input.getPush();

      if (push && push.presence > 0) {
        const pushX = (push.to[0] - push.from[0]) * rect.width;
        const pushY = (push.to[1] - push.from[1]) * rect.height;

        record.pushFrames += 1;
        record.maxPush = Math.max(record.maxPush, Math.hypot(pushX, pushY));
        record.fingerDrift += Math.hypot(pushX - canvasX, pushY - canvasY);
      }
      if (phase === 'fling' && !input.isPushing()) close();
    };

    canvas.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchstart', handleAnyTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    canvas.addEventListener('pointercancel', handlePointerCancel);
    scheduler.add(recordFrame);
    const stopWatchingStart = input.onPushStart(() => onInputPushRef.current('start'));
    const stopWatchingEnd = input.onPushEnd(() => onInputPushRef.current('end'));

    return () => {
      stopWatchingStart();
      stopWatchingEnd();
      scheduler.remove(recordFrame);
      canvas.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchstart', handleAnyTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
      canvas.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [shaderContext]);

  return null;
}
