'use client';

import { useEffect, useMemo } from 'react';

import {
  cos,
  fract,
  fwidth,
  max,
  mix,
  type ShaderNodeObject,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
} from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, type Node, PlaneGeometry } from 'three/webgpu';

import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import type { ColorStop } from '../shared/color.js';
import { useColorStops } from '../shared/use-color-stops.js';
import { type BandPalette, createAveragePass, createRampPass } from './bands.js';
import { createFlowPass, inlineVelocity, type PathSampler, traceFlow } from './flow.js';
import { createPaintPass } from './paint.js';

const STEP_COUNT = 8;

const STEP_LENGTH = 0.0375;

const FADE_START = 0.25;

const PAINT_SHIFT = 1;

const FULL_PAINT_SWIRL = 0.2;

export interface LiquidGradientShaderProps {
  stops: ColorStop[];
  angle: AnimatableProp<number>;
  repeat: AnimatableProp<number>;
  softness: AnimatableProp<number>;
  swirl: AnimatableProp<number>;
  scale: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  seed: number;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function LiquidGradientShader({
  stops,
  angle,
  repeat,
  softness,
  swirl,
  scale,
  speed,
  seed,
  colorSpace,
  hueInterpolation,
}: LiquidGradientShaderProps) {
  const shaderContext = useShaderContext();

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  const phaseUniform = useAnimatableSpeed(speed);

  const angleUniform = useAnimatableUniform<number>(angle);
  const repeatUniform = useAnimatableUniform<number>(repeat);
  const softnessUniform = useAnimatableUniform<number>(softness);
  const swirlUniform = useAnimatableUniform<number>(swirl);
  const scaleUniform = useAnimatableUniform<number>(scale);

  const aspectNode = useAspectUniform();

  const seedUniform = useMemo(() => uniform(0), []);

  useEffect(() => {
    seedUniform.value = Math.round(Math.abs(seed));
    shaderContext?.scheduler.requestRender();
  }, [shaderContext, seedUniform, seed]);

  const { stopsKey, rampStops, revision } = useColorStops(stops);

  useEffect(
    () => {
      if (!shaderContext) return;

      const centered = uv().sub(vec2(0.5, 0.5));
      const flowPoint = vec2(centered.x.mul(aspectNode), centered.y).mul(scaleUniform);

      const flowInputs = { seed: seedUniform, phase: phaseUniform };
      const flowPass = createFlowPass(shaderContext, flowInputs);
      const velocityAt = flowPass?.velocityAt ?? inlineVelocity(flowInputs);

      const paintPass = createPaintPass(shaderContext, { seed: seedUniform });

      const angleRadians = angleUniform.mul(Math.PI / 180);
      const direction = vec2(cos(angleRadians), sin(angleRadians));
      const pixelCoord = centered.dot(direction).add(0.5);

      const safeScale = max(scaleUniform, 0.001);
      const coordPerCell = vec2(direction.x.div(aspectNode), direction.y).div(safeScale);

      const paintStrength = smoothstep(0, FULL_PAINT_SWIRL, swirlUniform).mul(PAINT_SHIFT);

      const paintedCoord = (
        bandCoord: ShaderNodeObject<Node>,
        point: ShaderNodeObject<Node>,
        strength: ShaderNodeObject<Node>,
      ) => bandCoord.add(paintPass.paintAt(point).mul(strength));

      const bandPosition = (coordinate: ShaderNodeObject<Node>) =>
        fract(coordinate.mul(max(repeatUniform, 1)).mul(0.5))
          .mul(2)
          .sub(1)
          .abs()
          .oneMinus();

      const palette: BandPalette = {
        stops: rampStops(),
        revision,
        colorSpace,
        hueInterpolation,
      };
      const averagePass = createAveragePass(shaderContext, palette, softnessUniform);
      const rampPass = createRampPass(shaderContext, palette);

      const colorAt = (
        coordinate: ShaderNodeObject<Node>,
        averageColor: ShaderNodeObject<Node>,
      ) => {
        const footprint = fwidth(coordinate).mul(max(repeatUniform, 1));

        const bandColor = rampPass.colorAt(bandPosition(coordinate), softnessUniform, footprint);

        return mix(bandColor, averageColor, smoothstep(FADE_START, 1, footprint));
      };

      const sampleAlongPath = (): PathSampler => {
        const startPoint = flowPoint.toVar();
        const startCoord = pixelCoord.toVar();
        const perCell = coordPerCell.toVar();
        const strength = paintStrength.toVar();
        const averageColor = averagePass.color.toVar();

        return (offset) =>
          colorAt(
            paintedCoord(startCoord.add(offset.dot(perCell)), startPoint.add(offset), strength),
            averageColor,
          );
      };

      const material = new MeshBasicNodeMaterial();

      material.colorNode = traceFlow(flowPoint, {
        steps: STEP_COUNT,
        stepLength: swirlUniform.mul(STEP_LENGTH),
        velocityAt,
        sampleAlongPath,
      });

      const mesh = new Mesh(new PlaneGeometry(2, 2), material);

      shaderContext.scene.add(mesh);

      shaderContext.scheduler.requestRender();

      return () => {
        shaderContext.scene.remove(mesh);
        flowPass?.dispose();
        paintPass.dispose();
        averagePass.dispose();
        rampPass.dispose();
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
      angleUniform,
      repeatUniform,
      softnessUniform,
      swirlUniform,
      scaleUniform,
      aspectNode,
      phaseUniform,
      seedUniform,
      stopsKey,
      colorSpace,
      hueInterpolation,
    ],
  );

  return null;
}
