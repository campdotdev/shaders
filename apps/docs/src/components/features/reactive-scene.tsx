'use client';

import { useEffect, useRef, useState } from 'react';

import { CursorSmudge, LiquidGradient, ShaderScene, useShaderContext } from '@camp-dev/shaders';
import { animate, type MotionValue, motionValue } from 'motion/react';

import { EASE_OUT } from '@/lib/easing';

import { REACTIVE_GRADIENT } from './reactive-gradient';
import { pointOnJ, REACTIVE_SMUDGE } from './reactive-smudge';
import { createScenePause } from './scene-pause';

export interface ReactiveSceneProps {
  onStillFrameChange: (ready: boolean) => void;
  onPausedChange: (paused: boolean) => void;
  decay: number;
  strokeAt: MotionValue<[number, number]> | null;
  resting: boolean;
  onPushStart: () => void;
  onPushEnd: () => void;
}

function PushEvents({ onStart, onEnd }: { onStart: () => void; onEnd: () => void }) {
  const context = useShaderContext();
  const callbacksRef = useRef({ onStart, onEnd });

  useEffect(() => {
    callbacksRef.current = { onStart, onEnd };
  });

  useEffect(() => {
    if (!context) return undefined;
    const { scheduler } = context;
    const input = context.getCursorInput();
    let contact = false;
    let pushing = false;
    const end = () => {
      contact = false;
      if (!pushing) return;
      pushing = false;
      callbacksRef.current.onEnd();
    };
    const watch = () => {
      if (!contact || pushing || !input.getPush()) return;
      pushing = true;
      callbacksRef.current.onStart();
    };
    const stopWatchingStart = input.onPushStart(() => {
      contact = true;
    });
    const stopWatchingEnd = input.onPushEnd(end);

    scheduler.add(watch);

    return () => {
      stopWatchingStart();
      stopWatchingEnd();
      scheduler.remove(watch);
      end();
    };
  }, [context]);

  return null;
}

function PauseEvents({ onChange }: { onChange: (paused: boolean) => void }) {
  const context = useShaderContext();
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    if (!context) return undefined;
    const report = (paused: boolean) => onChangeRef.current(paused);
    const stopWatching = context.scheduler.onPauseChange(report);

    return () => {
      stopWatching();
      report(false);
    };
  }, [context]);

  return null;
}

function RelayOnResize({ resting, relay }: { resting: boolean; relay: () => void }) {
  const context = useShaderContext();
  const latestRef = useRef({ resting, relay });

  useEffect(() => {
    latestRef.current = { resting, relay };
  });

  useEffect(() => {
    if (!context) return undefined;

    return context.canvasSize.on('change', () => {
      if (latestRef.current.resting) latestRef.current.relay();
    });
  }, [context]);

  return null;
}

export default function ReactiveScene({
  onStillFrameChange,
  onPausedChange,
  decay,
  strokeAt,
  resting,
  onPushStart,
  onPushEnd,
}: ReactiveSceneProps) {
  const [layPoint, setLayPoint] = useState<MotionValue<[number, number]> | null>(null);
  const [scenePause] = useState(createScenePause);
  const callbacksRef = useRef({ onStillFrameChange, onPausedChange });

  useEffect(() => {
    callbacksRef.current = { onStillFrameChange, onPausedChange };
  });

  useEffect(() => {
    if (!layPoint) return undefined;
    const controls = animate(0, 1, {
      duration: REACTIVE_SMUDGE.laySeconds,
      ease: EASE_OUT,
      onUpdate: (progress) => layPoint.set(pointOnJ(progress)),
    });

    void controls.then(() => {
      setLayPoint(null);
      callbacksRef.current.onStillFrameChange(true);
    });

    return scenePause.hold(controls);
  }, [layPoint, scenePause]);

  useEffect(() => {
    const dropStillFrame = () => callbacksRef.current.onStillFrameChange(false);

    return dropStillFrame;
  }, []);

  const layJ = () => {
    callbacksRef.current.onStillFrameChange(false);
    setLayPoint(motionValue(pointOnJ(0)));
  };

  const reportPause = (paused: boolean) => {
    scenePause.setPaused(paused);
    callbacksRef.current.onPausedChange(paused);
  };

  return (
    <ShaderScene onFirstPaint={layJ} scrollPush strokeAt={layPoint ?? strokeAt}>
      <LiquidGradient {...REACTIVE_GRADIENT} speed={0} />
      <CursorSmudge
        decay={decay}
        radius={REACTIVE_SMUDGE.radius}
        strength={REACTIVE_SMUDGE.strength}
      />
      <PushEvents onEnd={onPushEnd} onStart={onPushStart} />
      <PauseEvents onChange={reportPause} />
      <RelayOnResize relay={layJ} resting={resting} />
    </ShaderScene>
  );
}
