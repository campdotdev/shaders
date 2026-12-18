'use client';

import { useCallback, useEffect, useMemo } from 'react';

import {
  abs,
  clamp,
  Fn,
  max,
  mix,
  oneMinus,
  type ShaderNodeObject,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  LinearFilter,
  type Node,
  RenderTarget,
  type Texture,
  UnsignedByteType,
} from 'three/webgpu';

import { createTexturePass, simplexNoise } from '../../engine.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useBasePassUv } from '../../react/hooks/use-base-pass-uv/use-base-pass-uv.js';
import type { ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';

const FOLD_LIMIT = 0.25;

const STRETCH = 1.5;

const RISE_RATE = 0.1;

const MORPH_RATE = 0.5;

const SECOND_SLICE = 37.5;

const MIN_SCALE = 0.1;

const MIN_BAND_HEIGHT = 0.001;

const MIN_BAND_FEATHER = 0.001;

const TEXEL_PIXELS = 4;

function shiftTextureSide(cssSide: number, pixelRatio: number) {
  return Math.max(1, Math.ceil((cssSide * pixelRatio) / TEXEL_PIXELS));
}

export interface HeatShimmerShaderProps {
  strength: AnimatableProp<number>;
  scale: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  band: boolean;
  bandPosition: AnimatableProp<number>;
  bandHeight: AnimatableProp<number>;
  bandFeather: AnimatableProp<number>;
}

type FloatUniform = ReturnType<typeof uniform<number>>;

interface ShiftPassInputs {
  shaderContext: ShaderContextValue;
  aspect: FloatUniform;
  safeScale: ShaderNodeObject<Node>;
  rise: ShaderNodeObject<Node>;
  morph: ShaderNodeObject<Node>;
}

interface ShiftPass {
  texture: Texture;
  dispose: () => void;
}

function createShiftPass({
  shaderContext,
  aspect,
  safeScale,
  rise,
  morph,
}: ShiftPassInputs): ShiftPass | null {
  const renderer = shaderContext.renderer.three;

  const noiseNode = Fn(() => {
    const coordinate = uv();

    const noisePoint = vec2(coordinate.x.mul(aspect).div(STRETCH), coordinate.y.add(rise)).mul(
      safeScale,
    );

    const shift = vec2(
      simplexNoise(vec3(noisePoint, morph)),
      simplexNoise(vec3(noisePoint, morph.add(SECOND_SLICE))),
    );

    return vec4(clamp(shift.mul(0.5).add(0.5), 0, 1), 0, 1);
  })();

  const pass = createTexturePass(renderer, noiseNode, {
    width: 1,
    height: 1,
    type: UnsignedByteType,
    filter: LinearFilter,
  });
  const shiftTexture = pass.texture;

  if (shiftTexture === null) return null;

  const fit = ([width, height]: ResizeValue) => {
    const pixelRatio = renderer.getPixelRatio();

    pass.resize(shiftTextureSide(width, pixelRatio), shiftTextureSide(height, pixelRatio));
    shaderContext.scheduler.requestRender();
  };

  fit(shaderContext.canvasSize.get());
  const stopFitting = shaderContext.canvasSize.on('change', fit);

  const removePrePass = shaderContext.registerPrePass(pass.render);

  return {
    texture: shiftTexture,
    dispose() {
      removePrePass();
      stopFitting();
      pass.dispose();
    },
  };
}

export function HeatShimmerShader({
  strength,
  scale,
  speed,
  band,
  bandPosition,
  bandHeight,
  bandFeather,
}: HeatShimmerShaderProps) {
  const shaderContext = useShaderContext();

  const strengthUniform = useAnimatableUniform<number>(strength);
  const scaleUniform = useAnimatableUniform<number>(scale);
  const aspectUniform = useAspectUniform();
  const bandPositionUniform = useAnimatableUniform<number>(bandPosition);
  const bandHeightUniform = useAnimatableUniform<number>(bandHeight);
  const bandFeatherUniform = useAnimatableUniform<number>(bandFeather);
  const bandOnUniform = useAnimatableUniform<number>(band ? 1 : 0);

  const safeScale = useMemo(() => max(scaleUniform, MIN_SCALE), [scaleUniform]);

  const clock = useAnimatableSpeed(speed);

  const rise = useMemo(() => clock.mul(RISE_RATE), [clock]);
  const morph = useMemo(() => clock.mul(MORPH_RATE), [clock]);

  const shiftTexture = useMemo(() => texture(new RenderTarget(1, 1).texture, uv()), []);

  const shiftReady = useMemo(() => uniform(0), []);

  useEffect(() => {
    if (!shaderContext) return;
    const pass = createShiftPass({
      shaderContext,
      aspect: aspectUniform,
      safeScale,
      rise,
      morph,
    });

    if (!pass) return;
    shiftTexture.value = pass.texture;
    shiftReady.value = 1;

    return () => {
      shiftReady.value = 0;
      pass.dispose();
    };
  }, [shaderContext, shiftTexture, shiftReady, aspectUniform, safeScale, rise, morph]);

  const bandAmount = useCallback(
    (y: ShaderNodeObject<Node>) => {
      const halfHeight = max(bandHeightUniform, MIN_BAND_HEIGHT).mul(0.5);
      const fromMiddle = abs(y.sub(bandPositionUniform)).div(halfHeight);

      const feather = clamp(bandFeatherUniform, MIN_BAND_FEATHER, 1);
      const fade = oneMinus(smoothstep(oneMinus(feather), 1, fromMiddle));

      const mask = fade.mul(oneMinus(step(bandHeightUniform, 0)));

      return mix(1, mask, bandOnUniform);
    },
    [bandPositionUniform, bandHeightUniform, bandFeatherUniform, bandOnUniform],
  );

  useBasePassUv(
    (coordinate) => {
      const noise = shiftTexture.uv(coordinate).xy.mul(2).sub(1);

      const reach = clamp(strengthUniform, 0, 1)
        .mul(FOLD_LIMIT)
        .div(safeScale)
        .mul(shiftReady)
        .mul(bandAmount(coordinate.y));

      const shift = vec2(noise.x.div(aspectUniform), noise.y).mul(reach);

      return coordinate.add(shift);
    },
    [shiftTexture, shiftReady, strengthUniform, safeScale, aspectUniform, bandAmount],
  );

  return null;
}
