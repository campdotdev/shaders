'use client';

import { useEffect } from 'react';

import { cos, fract, mix, sin, smoothstep, sub, uv, vec2 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

import { colorRamp, type ColorSpace, type HueInterpolation } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { type ColorStop, colorStopsKey, toColorRampStops } from '../shared/color.js';

export interface LinearGradientShaderProps {
  stops: ColorStop[];
  angle: AnimatableProp<number>;
  center: PositionProp;
  repeat: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function LinearGradientShader({
  stops,
  angle,
  center,
  repeat,
  speed,
  colorSpace,
  hueInterpolation,
}: LinearGradientShaderProps) {
  const shaderContext = useShaderContext();

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  const stopsKey = colorStopsKey(stops);

  const speedUniform = useAnimatableUniform<number>(speed);
  const phaseUniform = useAnimatableSpeed(speed);

  const centerUniform = useAnimatablePoint(center, { screenOrigin: true });

  const angleUniform = useAnimatableUniform<number>(angle);

  const repeatUniform = useAnimatableUniform<number>(repeat);

  useEffect(() => {
    if (!shaderContext) return;

    const rampStops = toColorRampStops(stops);

    const angleRadians = angleUniform.mul(Math.PI / 180);
    const direction = vec2(cos(angleRadians), sin(angleRadians));

    const gradientCoord = uv().sub(centerUniform).dot(direction).add(0.5);

    const cosineAnimated = sub(1, cos(gradientCoord.add(phaseUniform).mul(Math.PI))).mul(0.5);
    const animatedGradientCoord = mix(
      gradientCoord,
      cosineAnimated,
      smoothstep(0, 0.01, speedUniform),
    );

    const tiled = fract(gradientCoord.mul(repeatUniform).sub(phaseUniform));

    const rampCoord = mix(animatedGradientCoord, tiled, smoothstep(1, 1.01, repeatUniform));

    const material = new MeshBasicNodeMaterial();

    const gradientColor = colorRamp(rampCoord, rampStops, colorSpace, hueInterpolation);

    material.colorNode = gradientColor;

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    shaderContext,
    stopsKey,
    speedUniform,
    phaseUniform,
    centerUniform,
    repeatUniform,
    angleUniform,
    colorSpace,
    hueInterpolation,
  ]);

  return null;
}
