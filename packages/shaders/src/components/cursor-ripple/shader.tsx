'use client';

import { useEffect, useMemo } from 'react';

import type { ShaderNodeObject } from 'three/tsl';
import { dot, max, oneMinus, smoothstep, texture, uniform, uv, vec2, vec4 } from 'three/tsl';
import type { Node, Texture } from 'three/webgpu';

import type { WaveField } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useBasePassUv } from '../../react/hooks/use-base-pass-uv/use-base-pass-uv.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';

const LIGHT_ANGLE_DEGREES = 225;

const TO_LIGHT = [
  Math.cos((LIGHT_ANGLE_DEGREES * Math.PI) / 180),
  Math.sin((LIGHT_ANGLE_DEGREES * Math.PI) / 180),
] as const;

const SHINE_SOFTNESS = 0.6;

function textureSize(source: Texture): { width: number; height: number } | null {
  const image: unknown = source.image;

  if (typeof image !== 'object' || image === null) return null;
  if (!('width' in image) || !('height' in image)) return null;
  const { width, height } = image;

  if (typeof width !== 'number' || typeof height !== 'number') return null;
  if (width <= 0 || height <= 0) return null;

  return { width, height };
}

export interface CursorRippleShaderProps {
  field: WaveField | null;
  refraction: AnimatableProp<number>;
  shine: AnimatableProp<number>;
}

export function CursorRippleShader({ field, refraction, shine }: CursorRippleShaderProps) {
  const shaderContext = useShaderContext();

  const refractionUniform = useAnimatableUniform<number>(refraction);
  const shineUniform = useAnimatableUniform<number>(shine);
  const aspectUniform = useAspectUniform();

  const fieldTexture = useMemo(() => {
    const initial = field?.texture ?? null;

    return initial === null ? null : texture(initial);
  }, [field]);

  const texelWidth = useMemo(() => uniform(0), []);
  const texelHeight = useMemo(() => uniform(0), []);

  useEffect(() => {
    if (!shaderContext || field === null || fieldTexture === null) return;

    const follow = () => {
      const current = field.texture;

      if (current === null) return;
      if (fieldTexture.value !== current) fieldTexture.value = current;
      const size = textureSize(current);

      if (size === null) return;
      texelWidth.value = 1 / size.width;
      texelHeight.value = 1 / size.height;
    };

    follow();
    const stopFollowingDraws = shaderContext.registerPrePass(follow);
    const stopFollowingResizes = field.onResize(() => {
      follow();
      shaderContext.scheduler.requestRender();
    });

    return () => {
      stopFollowingResizes();
      stopFollowingDraws();
    };
  }, [shaderContext, field, fieldTexture, texelWidth, texelHeight]);

  const slopeAt = (coordinate: ShaderNodeObject<Node>) => {
    if (fieldTexture === null) return null;

    const fieldPoint = vec2(coordinate.x, oneMinus(coordinate.y));
    const stepX = vec2(texelWidth, 0);
    const stepY = vec2(0, texelHeight);
    const heightAt = (point: ReturnType<typeof vec2>) => fieldTexture.uv(point).r;

    const riseX = heightAt(fieldPoint.add(stepX)).sub(heightAt(fieldPoint.sub(stepX)));
    const riseY = heightAt(fieldPoint.add(stepY)).sub(heightAt(fieldPoint.sub(stepY)));
    const run = texelHeight.mul(2);

    return vec2(riseX.div(run), riseY.div(run).negate());
  };

  useBasePassUv(
    (coordinate) => {
      const slope = slopeAt(coordinate);

      if (slope === null) return coordinate;

      const bend = vec2(slope.x.div(aspectUniform), slope.y).mul(refractionUniform);

      return coordinate.add(bend);
    },
    [fieldTexture, texelWidth, texelHeight, aspectUniform, refractionUniform],
  );

  usePostProcessPass(
    (input) => {
      const slope = slopeAt(uv());

      if (slope === null) return input;

      const facing = max(dot(slope, vec2(...TO_LIGHT)), 0);

      const glint = smoothstep(0, SHINE_SOFTNESS, facing);

      const light = glint.mul(shineUniform).mul(input.a);

      return vec4(input.rgb.add(light), input.a);
    },
    [fieldTexture, texelWidth, texelHeight, shineUniform],
  );

  return null;
}
