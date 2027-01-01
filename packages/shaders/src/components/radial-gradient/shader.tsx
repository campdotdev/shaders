'use client';

import { useEffect } from 'react';

import { clamp, cos, fract, length, mix, sin, step, uv, vec2 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

import { colorRamp, type ColorSpace, type HueInterpolation } from '../../engine.js';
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

export interface RadialGradientShaderProps {
  stops: ColorStop[];
  center: PositionProp;
  radius: AnimatableProp<number>;
  stretch: AnimatableProp<number>;
  angle: AnimatableProp<number>;
  repeat: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

const MIN_RADIUS = 0.001;

const MIN_STRETCH = 0.001;

export function RadialGradientShader({
  stops,
  center,
  radius,
  stretch,
  angle,
  repeat,
  speed,
  colorSpace,
  hueInterpolation,
}: RadialGradientShaderProps) {
  const shaderContext = useShaderContext();

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  const { stopsKey, rampStops } = useColorStops(stops);

  const radiusUniform = useAnimatableUniform<number>(radius);
  const stretchUniform = useAnimatableUniform<number>(stretch);
  const angleUniform = useAnimatableUniform<number>(angle);
  const repeatUniform = useAnimatableUniform<number>(repeat);
  const phaseUniform = useAnimatableSpeed(speed);

  const centerUniform = useAnimatablePoint(center, { screenOrigin: true });

  const aspectNode = useAspectUniform();

  useEffect(() => {
    if (!shaderContext) return;

    const centered = uv().sub(centerUniform);

    const corrected = vec2(centered.x.mul(aspectNode), centered.y);

    const angleRadians = angleUniform.mul(Math.PI / 180);
    const angleCos = cos(angleRadians);
    const angleSin = sin(angleRadians);
    const rotated = vec2(
      corrected.x.mul(angleCos).add(corrected.y.mul(angleSin)),
      corrected.y.mul(angleCos).sub(corrected.x.mul(angleSin)),
    );

    const shaped = vec2(rotated.x.div(stretchUniform.max(MIN_STRETCH)), rotated.y);

    const halfDiagonal = length(vec2(aspectNode.mul(0.5), 0.5));

    const gradientCoord = clamp(
      length(shaped).div(halfDiagonal).max(MIN_RADIUS).div(radiusUniform.max(MIN_RADIUS)),
      0,
      1,
    );

    const swept = fract(gradientCoord.mul(repeatUniform).sub(phaseUniform));

    const rampCoord = mix(swept, 1, step(1, gradientCoord));

    const material = new MeshBasicNodeMaterial();

    material.colorNode = colorRamp(rampCoord, rampStops(), colorSpace, hueInterpolation);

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
      shaderContext.scheduler.requestRender();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    shaderContext,
    stopsKey,
    radiusUniform,
    stretchUniform,
    angleUniform,
    repeatUniform,
    phaseUniform,
    centerUniform,
    aspectNode,
    colorSpace,
    hueInterpolation,
  ]);

  return null;
}
