'use client';

import { useEffect, useMemo } from 'react';

import {
  clamp,
  float,
  fwidth,
  mix,
  pow,
  screenSize,
  select,
  smoothstep,
  uniform,
  uv,
  vec2,
} from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector2 } from 'three/webgpu';

import {
  colorRamp,
  type ColorSpace,
  type HueInterpolation,
  mixColor,
  quantize,
  voronoiCells,
} from '../../engine.js';
import type { edgeGlow } from '../../primitives/edge-glow/edge-glow.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useColorUniform } from '../../react/hooks/use-color-uniform/use-color-uniform.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { type ColorStop, colorStopsKey, toColorRampStops } from '../shared/color.js';

const MAX_BORDER_GAP = 0.1;
const MAX_BORDER_SOFTNESS = 0.1;
const SHADING_RANGE = 2.5;
const GLOW_RANGE = 2.5;
const GLOW_EXPONENT = 1.5;
const GLOW_GAIN = 2.5;

export interface VoronoiShaderProps {
  stops: ColorStop[];
  steps: AnimatableProp<number>;
  shading: AnimatableProp<number>;
  scale: AnimatableProp<number>;
  seed: number;
  speed: AnimatableProp<number>;
  irregularity: AnimatableProp<number>;
  drift: AnimatableProp<number>;
  borderColor: string;
  borderWidth: AnimatableProp<number>;
  borderSoftness: AnimatableProp<number>;
  glow: AnimatableProp<number>;
  edge?: ReturnType<typeof edgeGlow>;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function VoronoiShader({
  stops,
  steps,
  shading,
  scale,
  seed,
  speed,
  irregularity,
  drift,
  borderColor,
  borderWidth,
  borderSoftness,
  glow,
  edge,
  colorSpace,
  hueInterpolation,
}: VoronoiShaderProps) {
  const shaderContext = useShaderContext();

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  const scaleUniform = useAnimatableUniform<number>(scale);

  const phaseUniform = useAnimatableSpeed(speed);
  const irregularityUniform = useAnimatableUniform<number>(irregularity);
  const driftUniform = useAnimatableUniform<number>(drift);
  const stepsUniform = useAnimatableUniform<number>(steps);
  const shadingUniform = useAnimatableUniform<number>(shading);

  const stopsKey = colorStopsKey(stops);

  const seedVec = useMemo(() => new Vector2(0, 0), []);
  const seedUniform = useMemo(() => uniform(seedVec), [seedVec]);

  useEffect(() => {
    seedVec.set(seed * 12.9898, seed * 78.233);
    shaderContext?.scheduler.requestRender();
  }, [shaderContext, seedVec, seed]);

  const borderColorUniform = useColorUniform(borderColor);

  const borderWidthUniform = useAnimatableUniform<number>(borderWidth);
  const borderSoftnessUniform = useAnimatableUniform<number>(borderSoftness);
  const glowUniform = useAnimatableUniform<number>(edge ? 0 : glow);

  const aspectNode = useAspectUniform();

  useEffect(
    () => {
      if (!shaderContext) return;

      const centered = uv().sub(0.5);
      const corrected = vec2(centered.x.mul(aspectNode), centered.y);
      const samplePoint = corrected.mul(scaleUniform).add(seedUniform);

      const cells = voronoiCells(samplePoint, {
        time: phaseUniform,
        jitter: irregularityUniform,
        drift: driftUniform,
      });

      const material = new MeshBasicNodeMaterial();

      const segmentCount = Math.max(stops.length - 1, 1);
      const levelCount = stepsUniform.mul(segmentCount).add(1);
      const snapped = quantize(cells.hash, levelCount);
      const cellValue = select(stepsUniform.greaterThan(0.5), snapped, cells.hash);

      const borderDepth = clamp(cells.edgeDistance.mul(SHADING_RANGE), 0, 1);
      const radialShift = borderDepth.sub(0.5).mul(shadingUniform);
      const rampInput = clamp(cellValue.add(radialShift), 0, 1);

      const cellColor = colorRamp(rampInput, toColorRampStops(stops), colorSpace, hueInterpolation);

      const gap = borderWidthUniform.mul(MAX_BORDER_GAP);
      const band = fwidth(cells.edgeDistance).add(borderSoftnessUniform.mul(MAX_BORDER_SOFTNESS));
      const cellMask = smoothstep(gap.sub(band), gap.add(band), cells.edgeDistance);

      const borderStrength = smoothstep(0.0, 0.002, borderWidthUniform);
      const borderMask = mix(float(1), cellMask, borderStrength);

      const strokedColor = mixColor(
        borderColorUniform,
        cellColor,
        borderMask,
        colorSpace,
        hueInterpolation,
      );

      const baseCellColor = colorRamp(
        cellValue,
        toColorRampStops(stops),
        colorSpace,
        hueInterpolation,
      );

      if (edge) {
        const rim = edge(cells.edgeDistance, scaleUniform.div(screenSize.y));

        material.colorNode = strokedColor.add(baseCellColor.max(0).mul(rim));
      } else {
        const glowMask = pow(
          clamp(cells.edgeDistance.mul(GLOW_RANGE), 0, 1).oneMinus(),
          GLOW_EXPONENT,
        );

        material.colorNode = strokedColor.add(
          baseCellColor.mul(glowUniform.mul(glowMask).mul(GLOW_GAIN).mul(borderMask)),
        );
      }

      const mesh = new Mesh(new PlaneGeometry(2, 2), material);

      shaderContext.scene.add(mesh);

      return () => {
        shaderContext.scene.remove(mesh);
        shaderContext.scheduler.requestRender();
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
      seedUniform,
      aspectNode,
      stopsKey,
      phaseUniform,
      irregularityUniform,
      driftUniform,
      stepsUniform,
      shadingUniform,
      borderColorUniform,
      borderWidthUniform,
      borderSoftnessUniform,
      glowUniform,
      edge,
      colorSpace,
      hueInterpolation,
    ],
  );

  return null;
}
