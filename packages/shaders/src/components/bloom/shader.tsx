'use client';

import { useEffect, useMemo } from 'react';

import type { ShaderNodeObject } from 'three/tsl';
import { clamp, dot, float, max, min, type uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import type { Node } from 'three/webgpu';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useResample } from '../../react/hooks/use-resample/use-resample.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { createBloomChain } from './chain.js';

type TSLValue = ShaderNodeObject<Node>;
type FloatUniform = ReturnType<typeof uniform<number>>;

const LUMINANCE_WEIGHTS = [0.2126, 0.7152, 0.0722] as const;

const KNEE = 0.5;

const MIN_KNEE_WIDTH = 1e-4;

export interface BloomShaderProps {
  threshold: AnimatableProp<number>;
  radius: AnimatableProp<number>;
  strength: AnimatableProp<number>;
}

function keepBright(color: TSLValue, threshold: FloatUniform): TSLValue {
  const luminance = dot(vec3(color.rgb), vec3(...LUMINANCE_WEIGHTS));

  const kneeEnd = max(threshold, 0);
  const kneeWidth = max(kneeEnd.mul(KNEE), MIN_KNEE_WIDTH);

  const progress = clamp(luminance.sub(kneeEnd.sub(kneeWidth)).div(kneeWidth), 0, 1);

  const kept = progress.mul(progress).mul(float(3).sub(progress.mul(2)));

  return color.mul(kept);
}

export function BloomShader({ threshold, radius, strength }: BloomShaderProps) {
  const shaderContext = useShaderContext();

  const thresholdUniform = useAnimatableUniform<number>(threshold);
  const radiusUniform = useAnimatableUniform<number>(radius);
  const strengthUniform = useAnimatableUniform<number>(strength);

  const chain = useMemo(
    () => createBloomChain(float(radiusUniform), () => strengthUniform.value > 0),
    [radiusUniform, strengthUniform],
  );

  useEffect(() => {
    if (!shaderContext) return;

    return chain.start(shaderContext);
  }, [chain, shaderContext]);

  useResample(
    (sampleBeneath) => {
      const brightAt = (offsetX: number, offsetY: number) =>
        keepBright(
          sampleBeneath(uv().add(vec2(offsetX, offsetY).mul(chain.brightTexel))),
          thresholdUniform,
        );

      chain.setSource(
        brightAt(-0.5, -0.5)
          .add(brightAt(0.5, -0.5))
          .add(brightAt(-0.5, 0.5))
          .add(brightAt(0.5, 0.5))
          .mul(0.25),
      );

      return (coordinate) => {
        const image = vec4(sampleBeneath(coordinate));
        const glow = vec4(chain.glowAt(coordinate)).mul(max(strengthUniform, 0));

        return vec4(image.rgb.add(glow.rgb), min(image.a.add(glow.a), 1));
      };
    },
    [chain, thresholdUniform, strengthUniform],
  );

  return null;
}
