'use client';

import { useEffect } from 'react';

import {
  cos,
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
  sin,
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
  Vector2,
} from 'three/webgpu';

import {
  colorRamp,
  type ColorSpace,
  createTexturePass,
  type HueInterpolation,
  type TSLNode,
} from '../../engine.js';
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

const triangleWave = (value: TSLNode): TSLValue => fract(value).sub(0.5).abs();

const triangleWave2 = (point: TSLValue): TSLValue =>
  vec2(
    triangleWave(point.x).add(triangleWave(point.y)),
    triangleWave(point.y.add(triangleWave(point.x))),
  );

interface Rotation {
  cosine: TSLValue;
  sine: TSLValue;
}

const rotateBy = (point: TSLValue, { cosine, sine }: Rotation): TSLValue =>
  vec2(point.x.mul(cosine).sub(point.y.mul(sine)), point.x.mul(sine).add(point.y.mul(cosine)));

const rotate2d = (point: TSLValue, angle: TSLNode): TSLValue =>
  rotateBy(point, { cosine: cos(angle), sine: sin(angle) });

interface MotionRotations {
  warp: Rotation;
  domain: Rotation;
}

const motionRotations = (phase: ReturnType<typeof uniform<number>>): MotionRotations => {
  const warpPhase = phase.mul(0.02);
  const domainPhase = phase.mul(0.01);

  return {
    warp: { cosine: cos(warpPhase).toVar(), sine: sin(warpPhase).toVar() },
    domain: { cosine: cos(domainPhase).toVar(), sine: sin(domainPhase).toVar() },
  };
};

const ridgeSum = (
  coords: TSLValue,
  { warp: warpRotation, domain: domainRotation }: MotionRotations,
  warpStrength: TSLNode,
): TSLValue => {
  let ridgeGain = 1.8;
  let warpGain = 2.5;
  let sum: TSLValue = float(0);
  let point = rotate2d(coords, coords.x.mul(0.06));
  let warpPoint = point;

  for (let octave = 0; octave < 5; octave += 1) {
    const warp = rotateBy(
      triangleWave2(warpPoint.mul(1.85)).mul(0.75).mul(warpStrength),
      warpRotation,
    );

    point = point.sub(warp.div(warpGain));

    warpPoint = warpPoint.mul(1.3);
    warpGain *= 0.45;
    ridgeGain *= 0.42;
    point = point.mul(sum.sub(1).mul(0.02).add(1.21));

    sum = sum.add(triangleWave(point.x.add(triangleWave(point.y))).mul(ridgeGain));
    point = rotateBy(point, domainRotation);
  }

  return sum;
};

const filaments = (sum: TSLValue): TSLValue => float(1).div(sum.mul(20).pow(1.3)).clamp(0, 1);

const FIELD_DENSITY = 0.7;

type FloatUniform = ReturnType<typeof uniform<number>>;
type Vector2Uniform = ReturnType<typeof uniform<Vector2>>;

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
}

function createFieldPass({
  shaderContext,
  resize,
  aspect,
  phase,
  waviness,
}: FieldPassInputs): FieldPass | null {
  const renderer = shaderContext.renderer.three;
  const patchCorner = uniform(new Vector2());
  const patchScale = uniform(new Vector2(1, 1));

  const fieldNode = Fn(() => {
    const skyPoint = uv().div(patchScale).add(patchCorner);

    return vec4(ridgeSum(vec2(skyPoint.y, skyPoint.x), motionRotations(phase), waviness), 0, 0, 1);
  })();

  const pass = createTexturePass(renderer, fieldNode, {
    width: 1,
    height: 1,
    type: HalfFloatType,
    filter: LinearFilter,
    format: RedFormat,
  });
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
  stops: ColorStop[];
  intensity: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  waviness: AnimatableProp<number>;
  coverage: AnimatableProp<number>;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

export function AuroraShader({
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
        const rotations = motionRotations(phaseUniform);

        return (samplePoint: TSLValue) =>
          ridgeSum(vec2(samplePoint.z, samplePoint.x), rotations, wavinessUniform);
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
