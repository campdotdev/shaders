'use client';

import { useEffect, useMemo } from 'react';

import { clamp, mix, uniform, uv, vec3 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector2 } from 'three/webgpu';

import {
  colorRamp,
  type ColorSpace,
  type HueInterpolation,
  quantize,
  simplexNoise,
} from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { type ColorStop, colorStopsKey, toColorRampStops } from '../shared/color.js';

export interface SimplexNoiseShaderProps {
  scale: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  contrast: AnimatableProp<number>;
  balance: AnimatableProp<number>;
  softness: AnimatableProp<number>;
  stops: ColorStop[];
  seed: number;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function SimplexNoiseShader({
  scale,
  speed,
  contrast,
  balance,
  softness,
  stops,
  seed,
  colorSpace,
  hueInterpolation,
}: SimplexNoiseShaderProps) {
  const shaderContext = useShaderContext();

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  const scaleUniform = useAnimatableUniform<number>(scale);
  const phaseUniform = useAnimatableSpeed(speed);
  const contrastUniform = useAnimatableUniform<number>(contrast);
  const balanceUniform = useAnimatableUniform<number>(balance);
  const softnessUniform = useAnimatableUniform<number>(softness);

  const stopsKey = colorStopsKey(stops);

  const seedVec = useMemo(() => new Vector2(0, 0), []);
  const seedUniform = useMemo(() => uniform(seedVec), [seedVec]);

  useEffect(() => {
    seedVec.set(seed * 12.9898, seed * 78.233);
    shaderContext?.scheduler.requestRender();
  }, [shaderContext, seedVec, seed]);

  useEffect(
    () => {
      if (!shaderContext) return;

      const sampleXY = uv().mul(scaleUniform).add(seedUniform);
      const samplePoint = vec3(sampleXY, phaseUniform);

      const rawNoise = simplexNoise(samplePoint);
      const normalized = rawNoise.add(1).mul(0.5);

      const balanceShift = balanceUniform.sub(0.5).mul(2);
      const balanced = clamp(normalized.add(balanceShift), 0, 1);

      const contrastedValue = clamp(balanced.sub(0.5).mul(contrastUniform).add(0.5), 0, 1);

      const stepCount = Math.max(stops.length, 1);
      const quantized = quantize(contrastedValue, stepCount);
      const bandedValue = mix(quantized, contrastedValue, softnessUniform);

      const rampStops = toColorRampStops(stops);

      const material = new MeshBasicNodeMaterial();

      material.colorNode = colorRamp(bandedValue, rampStops, colorSpace, hueInterpolation);

      const mesh = new Mesh(new PlaneGeometry(2, 2), material);

      shaderContext.scene.add(mesh);

      return () => {
        shaderContext.scene.remove(mesh);
        try {
          material.dispose();
        } catch {}
        try {
          mesh.geometry.dispose();
        } catch {}
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      shaderContext,
      scaleUniform,
      phaseUniform,
      contrastUniform,
      balanceUniform,
      softnessUniform,
      seedUniform,
      stopsKey,
      colorSpace,
      hueInterpolation,
    ],
  );

  return null;
}
