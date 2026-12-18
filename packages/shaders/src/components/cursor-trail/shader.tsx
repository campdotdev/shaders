'use client';

import { useEffect, useMemo, useRef } from 'react';

import { oneMinus, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { Texture, Vector2 as ThreeVector2 } from 'three/webgpu';

import {
  createReducedMotionWatcher,
  type PushStroke,
  type SchedulerTick,
  type Vector2,
} from '../../engine.js';
import { readStroke } from '../../inputs/cursor-input/read-stroke.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useResample } from '../../react/hooks/use-resample/use-resample.js';
import { onBoxResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import type { CursorTrailProps } from './cursor-trail.js';
import { createTrailField } from './field.js';
import { createGrowth } from './grow.js';
import { createTrailPath, MAX_POINTS } from './path.js';

const WAKE_SECONDS = 1 / 60;

export function CursorTrailShader({
  radius = 0.1,
  intensity = 0.5,
  decay = 0.75,
  hold = false,
  grow = 0.3,
  smoothing = 0.05,
}: CursorTrailProps) {
  const context = useShaderContext();
  const radiusUniform = useAnimatableUniform(radius);
  const intensityUniform = useAnimatableUniform(intensity);
  const decayUniform = useAnimatableUniform(decay);
  const growUniform = useAnimatableUniform(grow);
  const smoothingUniform = useAnimatableUniform(smoothing);
  const fieldTexture = useMemo(() => texture(new Texture(), uv()), []);
  const active = useMemo(() => uniform(0), []);
  const aspect = useAspectUniform();

  useStaticSceneHint(true);

  const holdRef = useRef(hold);

  useEffect(() => {
    holdRef.current = hold;
    context?.scheduler.requestRender();
  }, [context, hold]);

  useResample(
    (sampleBeneath) => (coordinate) => {
      const beneath = sampleBeneath(coordinate);
      const heat = fieldTexture.uv(vec2(coordinate.x, oneMinus(coordinate.y))).r.mul(active);
      const lift = heat.mul(intensityUniform);

      return vec4(vec3(beneath.rgb).add(lift.mul(beneath.a)), beneath.a);
    },
    [fieldTexture, active, intensityUniform],
  );

  useEffect(() => {
    if (!context) return;
    const { scheduler } = context;
    const input = context.getCursorInput();
    const size = context.renderer.three.getSize(new ThreeVector2());
    const field = createTrailField(context.renderer.three, size.width, size.height);
    const path = createTrailPath();
    const packed = new Float32Array(MAX_POINTS * 4);
    const motion = createReducedMotionWatcher();
    let previous: Vector2 | null = null;
    let inside = false;
    let hovering = false;
    let pendingStroke: PushStroke | null = null;
    let pendingDelta = 0;
    let running = false;
    let changed = true;
    const growth = createGrowth();

    const endStroke = () => {
      previous = null;
      inside = false;
      if (!input.isScripting()) pendingStroke = null;
      scheduler.requestRender();
    };

    const endHover = () => {
      hovering = false;
      endStroke();
    };

    const resumeHover = () => {
      if (!hovering || inside) return;
      inside = true;
      previous = input.getTarget();
      scheduler.requestRender();
    };

    const canvas = context.renderer.three.domElement;

    window.addEventListener('blur', endStroke);
    window.addEventListener('focus', resumeHover);
    canvas.addEventListener('pointerleave', endHover);
    canvas.addEventListener('pointercancel', endHover);

    const stopMoves = input.onMove(() => {
      const currentInside = input.isInside();

      if (!currentInside || !inside) previous = currentInside ? input.getTarget() : null;
      inside = currentInside;
      hovering = currentInside;
      if (inside) scheduler.requestRender();
    });
    const stopPause = scheduler.onPauseChange((paused) => {
      pendingStroke = null;
      pendingDelta = 0;
      if (paused) return;
      previous = inside ? input.getTarget() : null;
      scheduler.requestRender();
    });
    const stopMotion = motion.subscribe(() => scheduler.requestRender());

    const gather = ({ delta }: SchedulerTick) => {
      const current = inside ? input.getTarget() : null;

      pendingStroke = readStroke(input, previous, current);
      previous = current;
      pendingDelta = running ? delta : Math.min(delta, WAKE_SECONDS);
      running = pendingStroke !== null || changed || growth.share > 0;
      if (running) scheduler.requestRender();
    };

    scheduler.add(gather);

    const stepPath = (delta: number) => {
      const visible = intensityUniform.value > 0 && radiusUniform.value > 0;
      const disabled = !visible || motion.scale() <= 0;
      const rest = visible && holdRef.current && !input.isScripting() ? previous : null;

      const grown = growth.step(pendingStroke, delta, aspect.value, disabled);

      path.step({
        delta,
        stroke: pendingStroke,
        rest,
        radius: radiusUniform.value * (1 + Math.max(0, growUniform.value) * grown),
        decay: decayUniform.value,
        smoothing: smoothingUniform.value,
        aspect: aspect.value,
        disabled,
      });

      return path.pack(packed);
    };

    const stopPass = context.registerPrePass(() => {
      const delta = pendingDelta;
      const count = stepPath(delta);

      pendingStroke = null;
      pendingDelta = 0;

      if (count === 0 || growUniform.value <= 0) growth.reset();

      changed = field.draw(packed, count) || (delta <= 0 && count > 0);
      const current = field.texture;

      active.value = current ? 1 : 0;
      if (current) fieldTexture.value = current;
    });
    const stopResize = onBoxResize(context.canvasSize, (width, height) => {
      field.resize(width, height);
      scheduler.requestRender();
    });

    scheduler.requestRender();

    return () => {
      window.removeEventListener('blur', endStroke);
      window.removeEventListener('focus', resumeHover);
      canvas.removeEventListener('pointerleave', endHover);
      canvas.removeEventListener('pointercancel', endHover);
      stopMoves();
      stopPause();
      stopMotion();
      stopPass();
      stopResize();
      scheduler.remove(gather);
      motion.dispose();
      field.dispose();
      active.value = 0;
      scheduler.requestRender();
    };
  }, [
    context,
    fieldTexture,
    active,
    aspect,
    intensityUniform,
    radiusUniform,
    decayUniform,
    growUniform,
    smoothingUniform,
  ]);

  return null;
}
