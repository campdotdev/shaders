'use client';

import { length, max, smoothstep, uv, vec2, vec4 } from 'three/tsl';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';

const SOFTNESS = 0.9;

const MIN_RADIUS = 1e-4;

export interface CursorSpotlightShaderProps {
  center: AnimatableProp<readonly [number, number]>;
  presence: AnimatableProp<number>;
  radius: AnimatableProp<number>;
  intensity: AnimatableProp<number>;
}

export function CursorSpotlightShader({
  center,
  presence,
  radius,
  intensity,
}: CursorSpotlightShaderProps) {
  const presenceUniform = useAnimatableUniform<number>(presence);
  const radiusUniform = useAnimatableUniform<number>(radius);
  const intensityUniform = useAnimatableUniform<number>(intensity);
  const centerUniform = useAnimatablePoint(center);
  const aspectUniform = useAspectUniform();

  usePostProcessPass(
    (input) => {
      const offset = uv().sub(centerUniform);
      const distance = length(vec2(offset.x.mul(aspectUniform), offset.y));

      const reach = max(radiusUniform, MIN_RADIUS);
      const fadeStart = reach.mul(1 - SOFTNESS);
      const falloff = smoothstep(fadeStart, reach, distance).oneMinus();

      const lift = intensityUniform.mul(falloff).mul(presenceUniform);
      const gain = lift.add(1);

      return vec4(input.rgb.mul(gain), input.a);
    },
    [presenceUniform, radiusUniform, intensityUniform, centerUniform, aspectUniform],
  );

  return null;
}
