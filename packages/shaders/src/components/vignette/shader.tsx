'use client';

import { length, smoothstep, uv, vec2, vec4 } from 'three/tsl';

import { mixColor } from '../../engine.js';
import type { ColorSpace, HueInterpolation } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useColorUniform } from '../../react/hooks/use-color-uniform/use-color-uniform.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';

export interface VignetteShaderProps {
  intensity: AnimatableProp<number>;
  feather: AnimatableProp<number>;
  center: PositionProp;
  radius: AnimatableProp<number>;
  color: string;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function VignetteShader({
  intensity,
  feather,
  center,
  radius,
  color,
  colorSpace,
  hueInterpolation,
}: VignetteShaderProps) {
  const intensityUniform = useAnimatableUniform(intensity);
  const featherUniform = useAnimatableUniform(feather);
  const radiusUniform = useAnimatableUniform(radius);

  const centerUniform = useAnimatablePoint(center);

  const colorUniform = useColorUniform(color);

  const aspectNode = useAspectUniform();

  usePostProcessPass(
    (input) => {
      const aspect = aspectNode;
      const centered = uv().sub(centerUniform);
      const corrected = vec2(centered.x.mul(aspect), centered.y);
      const distance = length(corrected);

      const featherStart = radiusUniform.mul(featherUniform.oneMinus());
      const mask = smoothstep(featherStart, radiusUniform, distance);
      const factor = mask.mul(intensityUniform);

      const blended = mixColor(input.rgb, colorUniform, factor, colorSpace, hueInterpolation);

      return vec4(blended, input.a);
    },
    [
      intensityUniform,
      featherUniform,
      radiusUniform,
      centerUniform,
      colorUniform,
      aspectNode,
      colorSpace,
      hueInterpolation,
    ],
  );

  return null;
}
