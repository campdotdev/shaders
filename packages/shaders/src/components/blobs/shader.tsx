'use client';

import { useEffect, useMemo } from 'react';

import { add, clamp, fwidth, smoothstep, sub, uniform, uv, vec2, vec4 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

import { colorRamp, type ColorSpace, type HueInterpolation, metaballs } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import type { ColorStop } from '../shared/color.js';
import { useColorStops } from '../shared/use-color-stops.js';

const THRESHOLD = 0.4;
const MAX_SOFTNESS = 0.35;
const DEPTH_RANGE = 1.5;

export interface BlobsShaderProps {
  stops: ColorStop[];
  count: AnimatableProp<number>;
  size: AnimatableProp<number>;
  sizeVariation: AnimatableProp<number>;
  spread: AnimatableProp<number>;
  softness: AnimatableProp<number>;
  shading: AnimatableProp<number>;
  center: PositionProp;
  speed: AnimatableProp<number>;
  seed: number;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function BlobsShader({
  stops,
  count,
  size,
  sizeVariation,
  spread,
  softness,
  shading,
  center,
  speed,
  seed,
  colorSpace,
  hueInterpolation,
}: BlobsShaderProps) {
  const shaderContext = useShaderContext();

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  const countUniform = useAnimatableUniform<number>(count);
  const sizeUniform = useAnimatableUniform<number>(size);
  const sizeVariationUniform = useAnimatableUniform<number>(sizeVariation);
  const spreadUniform = useAnimatableUniform<number>(spread);
  const softnessUniform = useAnimatableUniform<number>(softness);
  const shadingUniform = useAnimatableUniform<number>(shading);
  const phaseUniform = useAnimatableSpeed(speed);

  const centerUniform = useAnimatablePoint(center, { screenOrigin: true });

  const seedUniform = useMemo(() => uniform(0), []);

  useEffect(() => {
    seedUniform.value = seed;
    shaderContext?.scheduler.requestRender();
  }, [shaderContext, seedUniform, seed]);

  const { stopsKey, rampStops } = useColorStops(stops);

  const aspectNode = useAspectUniform();

  useEffect(
    () => {
      if (!shaderContext) return;

      const centered = uv().sub(centerUniform);
      const samplePoint = vec2(centered.x.mul(aspectNode), centered.y);

      const balls = metaballs(samplePoint, {
        count: countUniform,
        size: sizeUniform,
        sizeVariation: sizeVariationUniform,
        spread: spreadUniform,
        time: phaseUniform,
        seed: seedUniform,
      });

      const material = new MeshBasicNodeMaterial();

      const band = fwidth(balls.field).add(softnessUniform.mul(MAX_SOFTNESS));
      const mask = smoothstep(sub(THRESHOLD, band), add(THRESHOLD, band), balls.field);

      const depth = clamp(balls.field.sub(THRESHOLD).mul(DEPTH_RANGE), 0, 1);
      const rampInput = clamp(balls.blend.add(depth.sub(0.5).mul(shadingUniform)), 0, 1);

      const gooColor = colorRamp(rampInput, rampStops(), colorSpace, hueInterpolation);

      material.transparent = true;
      material.colorNode = vec4(gooColor, mask);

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
      countUniform,
      sizeUniform,
      sizeVariationUniform,
      spreadUniform,
      softnessUniform,
      shadingUniform,
      centerUniform,
      phaseUniform,
      seedUniform,
      aspectNode,
      stopsKey,
      colorSpace,
      hueInterpolation,
    ],
  );

  return null;
}
