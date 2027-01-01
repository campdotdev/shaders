'use client';

import { useEffect, useMemo } from 'react';

import { float, floor, screenSize, select, uniform, vec3, vec4 } from 'three/tsl';

import { ditherThreshold } from '../../engine.js';
import { linearToOklab } from '../../primitives/color-space/oklab.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useColorUniforms } from '../../react/hooks/use-color-uniforms/use-color-uniforms.js';
import { useResample } from '../../react/hooks/use-resample/use-resample.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';

export interface PaletteMapShaderProps {
  colors: string[];
  pixelSize: AnimatableProp<number>;
  spread: AnimatableProp<number>;
}

const MIN_ALPHA = 1e-4;

export function PaletteMapShader({ colors, pixelSize, spread }: PaletteMapShaderProps) {
  const pixelSizeUniform = useAnimatableUniform(pixelSize);
  const spreadUniform = useAnimatableUniform(spread);

  const { colorUniforms } = useColorUniforms(colors);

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

  useResample(
    (sampleBeneath) => (coordinate) => {
      const cellPx = pixelSizeUniform.mul(dprUniform).max(1);
      const cellIndex = floor(coordinate.mul(screenSize).div(cellPx));

      const cellCenter = cellIndex.add(0.5).mul(cellPx).div(screenSize);

      const beneath = sampleBeneath(cellCenter);

      const color = vec3(beneath.rgb).div(beneath.a.max(MIN_ALPHA));

      const lightness = linearToOklab(color).x;

      const noise = ditherThreshold('blue-noise', cellIndex).mul(255).add(0.5).div(256);

      const rounding = noise.sub(0.5).mul(spreadUniform).add(0.5);

      const lastIndex = colors.length - 1;
      const level = lightness.mul(lastIndex).add(rounding).floor().clamp(0, lastIndex);

      const palette = colorUniforms().map((entry) => vec3(entry));
      let picked = palette[0] ?? vec3(0, 0, 0);

      for (let index = 1; index < palette.length; index += 1) {
        const next = palette[index];

        if (next !== undefined) {
          picked = select(level.greaterThanEqual(float(index)), next, picked);
        }
      }

      return vec4(picked.mul(beneath.a), beneath.a);
    },
    [colors.length, pixelSizeUniform, spreadUniform, dprUniform],
  );

  return null;
}
