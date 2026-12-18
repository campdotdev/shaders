'use client';

import { useEffect, useMemo } from 'react';

import { floor, mix, screenCoordinate, screenSize, step, uniform, vec3, vec4 } from 'three/tsl';

import { type DitherPattern, ditherThreshold, quantize } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useBasePassUv } from '../../react/hooks/use-base-pass-uv/use-base-pass-uv.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';

export type { DitherPattern } from '../../engine.js';

export interface DitherShaderProps {
  pixelSize: AnimatableProp<number>;
  levels: AnimatableProp<number>;
  spread: AnimatableProp<number>;
  threshold: AnimatableProp<number>;
  pattern: DitherPattern;
}

const GAMMA = 2.2;

export function DitherShader({ pixelSize, levels, spread, threshold, pattern }: DitherShaderProps) {
  const pixelSizeUniform = useAnimatableUniform(pixelSize);
  const levelsUniform = useAnimatableUniform(levels);
  const spreadUniform = useAnimatableUniform(spread);
  const thresholdUniform = useAnimatableUniform(threshold);

  const shaderContext = useShaderContext();
  const resize = useResize();
  const dprUniform = useMemo(
    () => uniform(resize.get()[2] || 1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const apply = () => {
      const rendererRatio = shaderContext?.renderer.three.getPixelRatio();

      dprUniform.value =
        rendererRatio !== undefined && rendererRatio > 0 ? rendererRatio : resize.get()[2] || 1;
      shaderContext?.scheduler.requestRender();
    };

    apply();

    return resize.on('change', apply);
  }, [resize, dprUniform, shaderContext]);

  useBasePassUv(
    (coordinate) => {
      const devicePixel = pixelSizeUniform.mul(dprUniform).max(1);
      const pixel = coordinate.mul(screenSize);
      const snapped = floor(pixel.div(devicePixel)).add(0.5).mul(devicePixel);

      return snapped.div(screenSize);
    },
    [pixelSizeUniform, dprUniform],
  );

  usePostProcessPass(
    (input) => {
      const devicePixel = pixelSizeUniform.mul(dprUniform).max(1);
      const cellCoord = screenCoordinate.xy.div(devicePixel);

      const mapValue = ditherThreshold(pattern, cellCoord);

      const rounding = mapValue.sub(0.5).mul(spreadUniform).add(0.5);

      const source = vec3(input.rgb)
        .max(0)
        .pow(1 / GAMMA);

      const quantized = quantize(source, levelsUniform, rounding);
      const ditheredRgb = quantized.pow(GAMMA);

      const luminance = source.dot(vec3(0.2126, 0.7152, 0.0722)).min(1);
      const affected = step(luminance, thresholdUniform);
      const outputRgb = mix(vec3(input.rgb), ditheredRgb, affected);

      return vec4(outputRgb, input.a);
    },
    [pixelSizeUniform, levelsUniform, spreadUniform, thresholdUniform, dprUniform, pattern],
  );

  return null;
}
