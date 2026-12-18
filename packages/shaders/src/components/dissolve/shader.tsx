'use client';

import { useEffect, useMemo } from 'react';

import { floor, mix, saturate, screenSize, smoothstep, uniform, uv, vec3, vec4 } from 'three/tsl';

import { fractalNoise, stableHash, stableHashUint } from '../../engine.js';
import {
  type AnimatableProp,
  isSignal,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';

export interface DissolveShaderProps {
  progress: AnimatableProp<number>;
  pixelSize: AnimatableProp<number>;
}

const FADE_WIDTH = 0.08;

const GRAIN = 0.3;

const NOISE_FREQUENCY = 2.5;

const MIN_ALPHA = 0.001;

export function DissolveShader({ progress, pixelSize }: DissolveShaderProps) {
  const progressUniform = useAnimatableUniform(progress);
  const pixelSizeUniform = useAnimatableUniform(pixelSize);

  useStaticSceneHint(!isSignal(progress));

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

  const aspectUniform = useAspectUniform();

  usePostProcessPass(
    (input) => {
      const blockPx = pixelSizeUniform.mul(dprUniform).max(1);
      const pixel = uv().mul(screenSize);
      const blockIndex = floor(pixel.div(blockPx));
      const blockCenterPx = blockIndex.add(0.5).mul(blockPx);
      const blockCenterUv = blockCenterPx.div(screenSize);

      const blockSeed = stableHashUint(
        blockIndex.x.toUint().add(stableHashUint(blockIndex.y.toUint())),
      );
      const blockRandom = stableHash(blockSeed);

      const noisePoint = vec3(blockCenterUv.x.mul(aspectUniform), blockCenterUv.y, 0).mul(
        NOISE_FREQUENCY,
      );
      const noise = saturate(fractalNoise(noisePoint, { octaves: 2 }).mul(0.5).add(0.5));

      const value = mix(noise, blockRandom, GRAIN);

      const target = progressUniform.mul(input.a);
      const threshold = target.mul(1 + FADE_WIDTH);

      const reveal = smoothstep(threshold.sub(FADE_WIDTH), threshold, value).oneMinus();

      const restoredRgb = vec3(input.rgb).div(input.a.max(MIN_ALPHA));

      return vec4(restoredRgb.mul(reveal), reveal);
    },
    [progressUniform, pixelSizeUniform, aspectUniform, dprUniform],
  );

  return null;
}
