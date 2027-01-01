'use client';

import { useEffect } from 'react';

import { atan2, fract, uv, vec2 } from 'three/tsl';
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

export interface ConicGradientShaderProps {
  stops: ColorStop[];
  center: PositionProp;
  angle: AnimatableProp<number>;
  repeat: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function ConicGradientShader({
  stops,
  center,
  angle,
  repeat,
  speed,
  colorSpace,
  hueInterpolation,
}: ConicGradientShaderProps) {
  const shaderContext = useShaderContext();

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  const { stopsKey, rampStops } = useColorStops(stops);

  const centerUniform = useAnimatablePoint(center, { screenOrigin: true });

  const angleUniform = useAnimatableUniform<number>(angle);
  const repeatUniform = useAnimatableUniform<number>(repeat);

  const phaseUniform = useAnimatableSpeed(speed);

  const aspectNode = useAspectUniform();

  useEffect(() => {
    if (!shaderContext) return;

    const centered = uv().sub(centerUniform);

    const corrected = vec2(centered.x.mul(aspectNode), centered.y);

    const turns = atan2(corrected.x, corrected.y).mul(1 / (2 * Math.PI));

    const angleTurns = angleUniform.mul(1 / 360);

    const coord = fract(turns.sub(angleTurns).mul(repeatUniform).sub(phaseUniform));

    const material = new MeshBasicNodeMaterial();

    material.colorNode = colorRamp(coord, rampStops(), colorSpace, hueInterpolation);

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
    centerUniform,
    angleUniform,
    repeatUniform,
    phaseUniform,
    aspectNode,
    colorSpace,
    hueInterpolation,
  ]);

  return null;
}
