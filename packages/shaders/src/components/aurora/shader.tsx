'use client';

import { useEffect } from 'react';

import {
  dot,
  exp2,
  float,
  floor,
  Fn,
  fract,
  Loop,
  mix,
  normalize,
  screenCoordinate,
  type ShaderNodeObject,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  FloatType,
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshBasicNodeMaterial,
  NearestFilter,
  type Node,
  PlaneGeometry,
  RedFormat,
  type Texture,
  UnsignedByteType,
  Vector2,
} from 'three/webgpu';

import {
  colorRamp,
  type ColorSpace,
  createTexturePass,
  type HueInterpolation,
} from '../../engine.js';
import { ridges } from '../../primitives/ridges/ridges.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import {
  type ResizeSignal,
  type ResizeValue,
  useResize,
} from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { type ColorStop, colorStopsKey, toColorRampStops } from '../shared/color.js';
import {
  BEND_OFFSET,
  fieldTextureSize,
  FIRST_SLICE,
  FOCAL_LENGTH,
  HORIZON_BEND,
  RAY_ORIGIN,
  RAY_Y_AT_BOTTOM,
  RAY_Y_AT_TOP,
  skyPatch,
  SLICE_CURVE,
  SLICE_SPREAD,
  STEP_COUNT,
} from './sky.js';

type TSLValue = ShaderNodeObject<Node>;

const hashNoise = (point: TSLValue): TSLValue => {
  const spread = fract(vec3(point.x, point.y, point.x).mul(0.1031));
  const mixed = spread.add(dot(spread, vec3(spread.y, spread.z, spread.x).add(33.33)));

  return fract(mixed.x.add(mixed.y).mul(mixed.z));
};

const filaments = (sum: TSLValue): TSLValue => float(1).div(sum.mul(20).pow(1.3)).clamp(0, 1);

const FIELD_DENSITY = 0.7;

type FloatUniform = ReturnType<typeof uniform<number>>;
type Vector2Uniform = ReturnType<typeof uniform<Vector2>>;

export type CachedPattern = (phase: FloatUniform) => (point: TSLValue) => TSLValue;

interface FieldPass {
  texture: Texture;
  patchCorner: Vector2Uniform;
  patchScale: Vector2Uniform;
  dispose: () => void;
}

interface FieldPassInputs {
  shaderContext: ShaderContextValue;
  resize: ResizeSignal;
  aspect: FloatUniform;
  phase: FloatUniform;
  waviness: FloatUniform;
  cachedPattern?: CachedPattern;
}

function createFieldPass({
  shaderContext,
  resize,
  aspect,
  phase,
  waviness,
  cachedPattern,
}: FieldPassInputs): FieldPass | null {
  const renderer = shaderContext.renderer.three;
  const patchCorner = uniform(new Vector2());
  const patchScale = uniform(new Vector2(1, 1));

  const fieldNode = Fn(() => {
    const skyPoint = uv().div(patchScale).add(patchCorner);
    const sample = cachedPattern?.(phase) ?? ridges(phase, waviness);

    return vec4(sample(vec2(skyPoint.y, skyPoint.x)), 0, 0, 1);
  })();

  const options = {
    width: 1,
    height: 1,
    filter: LinearFilter,
    format: RedFormat,
  } as const;
  let pass = createTexturePass(renderer, fieldNode, { ...options, type: HalfFloatType });

  if (pass.texture === null && cachedPattern) {
    pass = createTexturePass(renderer, fieldNode, { ...options, type: UnsignedByteType });
  }

  const fieldTexture = pass.texture;

  if (fieldTexture === null) return null;

  const fit = ([width, height]: ResizeValue) => {
    const patch = skyPatch(width > 0 && height > 0 ? width / height : aspect.value);
    const pixelRatio = renderer.getPixelRatio();
    const size = fieldTextureSize(patch, width * pixelRatio, height * pixelRatio, FIELD_DENSITY);

    patchCorner.value.set(patch.minX, patch.minZ);
    patchScale.value.set(1 / (patch.maxX - patch.minX), 1 / (patch.maxZ - patch.minZ));
    pass.resize(size.width, size.height);
    shaderContext.scheduler.requestRender();
  };

  fit(resize.get());
  const stopFitting = resize.on('change', fit);

  const removePrePass = shaderContext.registerPrePass(pass.render);

  return {
    texture: fieldTexture,
    patchCorner,
    patchScale,
    dispose() {
      removePrePass();
      stopFitting();
      pass.dispose();
    },
  };
}

export interface AuroraShaderProps {
  cachedPattern?: CachedPattern;
  stops: ColorStop[];
  intensity: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  waviness: AnimatableProp<number>;
  coverage: AnimatableProp<number>;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function AuroraShader({
  cachedPattern,
  stops,
  intensity,
  speed,
  waviness,
  coverage,
  colorSpace,
  hueInterpolation,
}: AuroraShaderProps) {
  const shaderContext = useShaderContext();

  const intensityUniform = useAnimatableUniform<number>(intensity);
  const phaseUniform = useAnimatableSpeed(speed);
  const wavinessUniform = useAnimatableUniform<number>(waviness);
  const coverageUniform = useAnimatableUniform<number>(coverage);

  const stopsKey = colorStopsKey(stops);

  const aspectNode = useAspectUniform();
  const resize = useResize();

  useEffect(() => {
    const material = new MeshBasicNodeMaterial();
    const rampStops = toColorRampStops(stops);

    material.transparent = true;
    material.premultipliedAlpha = true;

    const rampColorAt = (stepIndex: TSLValue) =>
      colorRamp(stepIndex.div(STEP_COUNT).pow(0.6), rampStops, colorSpace, hueInterpolation);

    const slicePalette = shaderContext
      ? createTexturePass(
          shaderContext.renderer.three,
          vec4(rampColorAt(floor(uv().x.mul(STEP_COUNT))), 1),
          { width: STEP_COUNT, height: 1, type: FloatType, filter: NearestFilter },
        )
      : null;

    slicePalette?.render();

    const paletteTexture = slicePalette?.texture ?? null;

    const sliceColorAt = (stepIndex: TSLValue) =>
      paletteTexture === null
        ? rampColorAt(stepIndex)
        : texture(paletteTexture, vec2(stepIndex.add(0.5).div(STEP_COUNT), 0.5)).rgb;

    const fieldPass = shaderContext
      ? createFieldPass({
          shaderContext,
          resize,
          aspect: aspectNode,
          phase: phaseUniform,
          waviness: wavinessUniform,
          cachedPattern,
        })
      : null;

    const auroraNode = Fn(() => {
      const ndcX = uv().x.sub(0.5).mul(2).mul(aspectNode);
      const ndcY = uv()
        .y.mul(RAY_Y_AT_TOP - RAY_Y_AT_BOTTOM)
        .add(RAY_Y_AT_BOTTOM);

      const rayDirection = normalize(vec3(ndcX, ndcY, FOCAL_LENGTH)).toVar();

      const fieldSumAt = (() => {
        if (fieldPass !== null) {
          const { texture: fieldTexture, patchCorner, patchScale } = fieldPass;

          return (samplePoint: TSLValue) =>
            texture(
              fieldTexture,
              vec2(samplePoint.x, samplePoint.z).sub(patchCorner).mul(patchScale),
            ).r;
        }
        const sample = ridges(phaseUniform, wavinessUniform);

        return (samplePoint: TSLValue) => sample(vec2(samplePoint.z, samplePoint.x));
      })();

      const jitterSeed = hashNoise(screenCoordinate.xy).toVar();

      const accumulated = vec4(0).toVar();
      const runningAverage = vec4(0).toVar();

      Loop(STEP_COUNT, ({ i }: { i: TSLValue }) => {
        const stepIndex = float(i);

        const jitter = jitterSeed.mul(0.006).mul(smoothstep(0, 15, stepIndex));

        const marchDistance = stepIndex
          .pow(SLICE_CURVE)
          .mul(SLICE_SPREAD)
          .add(FIRST_SLICE)
          .div(rayDirection.y.mul(HORIZON_BEND).add(BEND_OFFSET))
          .sub(jitter);

        const samplePoint = vec3(RAY_ORIGIN).add(rayDirection.mul(marchDistance));

        const fieldValue = filaments(fieldSumAt(samplePoint));

        const sliceColor = sliceColorAt(stepIndex);

        const slice = vec4(sliceColor.mul(fieldValue), fieldValue);

        runningAverage.assign(mix(runningAverage, slice, 0.5));

        const extinction = exp2(stepIndex.mul(-0.065).sub(2.5));

        accumulated.addAssign(runningAverage.mul(extinction).mul(smoothstep(0, 5, stepIndex)));
      });

      const fadeEdge = float(1).sub(coverageUniform).mul(1.4);
      const horizonMask = smoothstep(fadeEdge.sub(0.4), fadeEdge, uv().y);

      const shaped = smoothstep(
        0,
        1.1,
        accumulated.mul(horizonMask).mul(1.5).mul(intensityUniform),
      );

      return vec4(shaped.rgb, shaped.a.clamp(0, 1));
    })();

    material.colorNode = auroraNode;

    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    shaderContext?.scene.add(mesh);

    return () => {
      fieldPass?.dispose();
      shaderContext?.scene.remove(mesh);
      try {
        material.dispose();
      } catch {}
      slicePalette?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    shaderContext,
    cachedPattern,
    stopsKey,
    colorSpace,
    hueInterpolation,
    intensityUniform,
    phaseUniform,
    wavinessUniform,
    coverageUniform,
    aspectNode,
    resize,
  ]);

  return null;
}
