'use client';

import { cos, fract, mix, sin, smoothstep, sub, uv, vec2 } from 'three/tsl';

import { colorRamp, type ColorSpace, type HueInterpolation } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useSourceMount } from '../../react/hooks/use-source-mount/use-source-mount.js';
import type { ColorStop } from '../shared/color.js';
import { useColorStops } from '../shared/use-color-stops.js';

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
  const speedUniform = useAnimatableUniform<number>(speed);
  const phaseUniform = useAnimatableSpeed(speed);

  const centerUniform = useAnimatablePoint(center, { screenOrigin: true });

  const angleUniform = useAnimatableUniform<number>(angle);

  const repeatUniform = useAnimatableUniform<number>(repeat);

  const { stopsKey, rampStops } = useColorStops(stops);

  useSourceMount({
    build: () => {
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

      return colorRamp(rampCoord, rampStops(), colorSpace, hueInterpolation);
    },
    bakedKey: `${stopsKey}|${colorSpace}|${hueInterpolation}`,
    speeds: [speed],
  });

  return null;
}
