'use client';

import { useEffect, useMemo, useState } from 'react';

import { Vector2 as ThreeVector2 } from 'three/webgpu';

import { createWaveField, type SchedulerTick, type Vector2, type WaveField } from '../../engine.js';
import {
  type AnimatableProp,
  isSignal,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useCursor } from '../../react/hooks/use-cursor/use-cursor.js';
import { onBoxResize, useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { dampingForDecay } from './decay.js';
import { CursorRippleShader } from './shader.js';
import { deriveStroke } from './stroke.js';

export interface CursorRippleProps {
  refraction?: AnimatableProp<number>;
  radius?: AnimatableProp<number>;
  decay?: AnimatableProp<number>;
  shine?: AnimatableProp<number>;
}

function useAnimatableWrite<T>(value: AnimatableProp<T>, write: ((next: T) => void) | null) {
  useEffect(() => {
    if (!write) return;
    if (isSignal(value)) {
      write(value.get());

      return value.on('change', write);
    }
    write(value);

    return undefined;
  }, [value, write]);
}

let inertWarned = false;

function warnInertOnce(): void {
  if (inertWarned || process.env.NODE_ENV === 'production') return;
  inertWarned = true;
  console.warn(
    '[CursorRipple] The renderer cannot draw to a half-float render target ' +
      '(WebGL2 without EXT_color_buffer_float, or a lost device), so the ' +
      'ripple is off and the scene renders as if it were not mounted.',
  );
}

export function CursorRipple({
  refraction = 0.1,
  radius = 0.05,
  decay = 0.75,
  shine = 0.4,
}: CursorRippleProps) {
  const shaderContext = useShaderContext();

  useStaticSceneHint(true);
  const cursor = useCursor({ smoothing: 0 });
  const resize = useResize();
  const [field, setField] = useState<WaveField | null>(null);
  const [inert, setInert] = useState(false);

  useEffect(() => {
    if (!shaderContext) return;
    const renderer = shaderContext.renderer.three;
    const size = renderer.getSize(new ThreeVector2());
    const created = createWaveField(renderer, size.width, size.height);

    if (created.texture === null) {
      warnInertOnce();
      setInert(true);
    }

    const stopOnInert = created.onInert(() => {
      warnInertOnce();
      setInert(true);
      setField(null);
    });

    setField(created);

    return () => {
      stopOnInert();
      created.dispose();
      setField(null);
    };
  }, [shaderContext]);

  useEffect(() => {
    if (!shaderContext || !field) return;
    const { scheduler } = shaderContext;
    let previous: Vector2 | null = null;

    const drive = ({ delta }: SchedulerTick) => {
      const current = cursor.get();
      const stroke = cursor.isScripting()
        ? (cursor.getScriptedStroke() ?? undefined)
        : (deriveStroke(previous, current, cursor.presence.get()) ?? cursor.getPush() ?? undefined);
      const wasAwake = !field.atRest;

      previous = current;
      field.step(delta, stroke);
      const isAwake = !field.atRest;

      if (wasAwake || isAwake) scheduler.requestRender();
    };

    scheduler.add(drive);

    return () => scheduler.remove(drive);
  }, [shaderContext, field, cursor]);

  const writeRadius = useMemo(
    () =>
      field && shaderContext
        ? (next: number) => {
            field.tune({ strokeRadius: next });
            shaderContext.scheduler.requestRender();
          }
        : null,
    [field, shaderContext],
  );
  const writeDecay = useMemo(
    () =>
      field && shaderContext
        ? (next: number) => {
            const damping = dampingForDecay(next);

            field.tune({ heightDamping: damping, velocityDamping: damping });
            shaderContext.scheduler.requestRender();
          }
        : null,
    [field, shaderContext],
  );

  useAnimatableWrite(radius, writeRadius);
  useAnimatableWrite(decay, writeDecay);

  useEffect(() => {
    if (!field) return;

    return onBoxResize(resize, (width, height) => {
      if (width > 0 && height > 0) field.resize(width, height);
    });
  }, [field, resize]);

  if (inert) return null;

  return <CursorRippleShader field={field} refraction={refraction} shine={shine} />;
}
