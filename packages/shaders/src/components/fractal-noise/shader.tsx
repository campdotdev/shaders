'use client';

import { useEffect, useMemo } from 'react';

import { clamp, cos, float, max, mix, sin, uniform, uv, vec2, vec3 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector2 } from 'three/webgpu';

import {
  colorRamp,
  type ColorSpace,
  type FractalFold,
  fractalNoise,
  type HueInterpolation,
  quantize,
} from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { type ColorStop, colorStopsKey, toColorRampStops } from '../shared/color.js';

export type FractalNoiseStyle = 'clouds' | 'smoke' | 'veins';

const GAIN_MIN = 0.15;
const GAIN_MAX = 0.85;

const STYLE_FOLD: Record<FractalNoiseStyle, FractalFold> = {
  clouds: 'none',
  smoke: 'smooth',
  veins: 'sharp',
};

const STYLE_REMAP: Record<FractalNoiseStyle, { spread: number; lift: number }> = {
  clouds: { spread: 0.5, lift: 0.5 },
  smoke: { spread: 1.6, lift: 0.18 },
  veins: { spread: 1.4, lift: -0.28 },
};

export interface FractalNoiseShaderProps {
  style: FractalNoiseStyle;
  scale: AnimatableProp<number>;
  angle: AnimatableProp<number>;
  stretch: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  octaves: number;
  detail: AnimatableProp<number>;
  contrast: AnimatableProp<number>;
  balance: AnimatableProp<number>;
  softness: AnimatableProp<number>;
  stops: ColorStop[];
  seed: number;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function FractalNoiseShader({
  style,
  scale,
  angle,
  stretch,
  speed,
  octaves,
  detail,
  contrast,
  balance,
  softness,
  stops,
  seed,
  colorSpace,
  hueInterpolation,
}: FractalNoiseShaderProps) {
  const shaderContext = useShaderContext();

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  const scaleUniform = useAnimatableUniform<number>(scale);
  const angleUniform = useAnimatableUniform<number>(angle);
  const stretchUniform = useAnimatableUniform<number>(stretch);
  const phaseUniform = useAnimatableSpeed(speed);
  const detailUniform = useAnimatableUniform<number>(detail);
  const contrastUniform = useAnimatableUniform<number>(contrast);
  const balanceUniform = useAnimatableUniform<number>(balance);
  const softnessUniform = useAnimatableUniform<number>(softness);

  const aspectUniform = useAspectUniform();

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

      const centered = uv().sub(0.5);
      const squareX = centered.x.mul(aspectUniform);
      const squareY = centered.y;

      const angleRadians = angleUniform.mul(Math.PI / 180);
      const cosine = cos(angleRadians);
      const sine = sin(angleRadians);
      const along = squareX.mul(cosine).add(squareY.mul(sine));
      const across = squareY.mul(cosine).sub(squareX.mul(sine));

      const fieldXY = vec2(along.div(max(stretchUniform, 1)).div(aspectUniform), across).add(0.5);

      const sampleXY = fieldXY.mul(scaleUniform).add(seedUniform);
      const samplePoint = vec3(sampleXY, phaseUniform);

      const gainNode = mix(float(GAIN_MIN), float(GAIN_MAX), detailUniform);

      const rawNoise = fractalNoise(samplePoint, {
        octaves,
        gain: gainNode,
        fold: STYLE_FOLD[style],
      });

      const { spread, lift } = STYLE_REMAP[style];
      const normalized = clamp(rawNoise.mul(spread).add(lift), 0, 1);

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

      shaderContext.scheduler.requestRender();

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
      angleUniform,
      stretchUniform,
      aspectUniform,
      phaseUniform,
      detailUniform,
      contrastUniform,
      balanceUniform,
      softnessUniform,
      seedUniform,
      style,
      octaves,
      stopsKey,
      colorSpace,
      hueInterpolation,
    ],
  );

  return null;
}
