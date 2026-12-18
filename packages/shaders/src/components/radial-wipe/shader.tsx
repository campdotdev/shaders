'use client';

import { length, max, smoothstep, uv, vec2, vec3, vec4 } from 'three/tsl';

import {
  type AnimatableProp,
  isSignal,
  type PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';

export interface RadialWipeShaderProps {
  progress: AnimatableProp<number>;
  center: PositionProp;
  feather: AnimatableProp<number>;
}

const MIN_FEATHER = 0.001;

export function RadialWipeShader({ progress, center, feather }: RadialWipeShaderProps) {
  const progressUniform = useAnimatableUniform(progress);
  const featherUniform = useAnimatableUniform(feather);
  const centerUniform = useAnimatablePoint(center);

  useStaticSceneHint(!isSignal(progress));

  const aspectUniform = useAspectUniform();

  usePostProcessPass(
    (input) => {
      const toPixel = uv().sub(centerUniform);
      const corrected = vec2(toPixel.x.mul(aspectUniform), toPixel.y);
      const centerLifted = vec2(0, 0).add(centerUniform);
      const farCorner = max(centerLifted, centerLifted.oneMinus());
      const farDistance = length(vec2(farCorner.x.mul(aspectUniform), farCorner.y));
      const distance = length(corrected).div(farDistance);

      const band = featherUniform.max(MIN_FEATHER);
      const threshold = progressUniform.mul(band.add(1));

      const reveal = smoothstep(threshold.sub(band), threshold, distance).oneMinus();

      return vec4(vec3(input.rgb).mul(reveal), input.a.mul(reveal));
    },
    [progressUniform, featherUniform, centerUniform, aspectUniform],
  );

  return null;
}
