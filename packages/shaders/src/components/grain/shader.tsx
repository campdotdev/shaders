'use client';

import { floor, vec4 } from 'three/tsl';

import { grain } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';

export type GrainBlend = 'additive' | 'subtractive';

export interface GrainShaderProps {
  intensity: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  blend: GrainBlend;
}

export function GrainShader({ intensity, speed, blend }: GrainShaderProps) {
  const intensityUniform = useAnimatableUniform<number>(intensity);
  const phaseUniform = useAnimatableSpeed(speed);

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  usePostProcessPass(
    (input) => {
      const grainTime = floor(phaseUniform.mul(60));

      const grainValue = grain(intensityUniform, grainTime);

      if (blend === 'additive') {
        return input.add(vec4(grainValue, grainValue, grainValue, 0));
      }

      const positive = grainValue.abs();

      return input.sub(vec4(positive, positive, positive, 0));
    },
    [intensityUniform, phaseUniform, blend],
  );

  return null;
}
