'use client';

import { useEffect, useRef } from 'react';

import {
  abs,
  atan,
  Break,
  clamp,
  cos,
  cross,
  Discard,
  dot,
  float,
  floor,
  Fn,
  fract,
  If,
  length,
  Loop,
  max,
  min,
  mix,
  select,
  type ShaderNodeObject,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  HalfFloatType,
  LinearFilter,
  Mesh,
  MeshBasicNodeMaterial,
  type Node,
  PlaneGeometry,
  type Texture,
  type Vector2,
} from 'three/webgpu';

import {
  cameraRay,
  type ColorSpace,
  createTexturePass,
  getReducedMotionTimeScale,
  type HueInterpolation,
  marchHeightMap,
  mixColor,
  stableHash,
} from '../../engine.js';
import { linearToOklab, oklabToLinear } from '../../primitives/color-space/oklab.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';
import {
  type AnimatableProp,
  isSignal,
  type PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useColorUniform } from '../../react/hooks/use-color-uniform/use-color-uniform.js';
import { FULL_MOTION, useIntroClock } from '../../react/hooks/use-intro-clock/use-intro-clock.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';

type TSLValue = ShaderNodeObject<Node>;
type FloatUniform = ReturnType<typeof uniform<number>>;
type Vector2Uniform = ReturnType<typeof uniform<Vector2>>;

const STEP_SCALE = 0.5;

const MAX_SLOPE = 3;

const MAX_DISTANCE = 40;

const SLIP_FACE = 0.3;

const CREST_ROUNDING = 0.8;

const MEANDER = 1.5;

const GROUP_LENGTH = 3;

const GUST_ALONG = 1.6;
const GUST_ACROSS = 0.85;
const DRIFT_ALONG = 0.58;
const DRIFT_ACROSS = 1.6;
const DRIFT_RATE = 0.61;

const GUST_LIFT = 0.32;
const DRIFT_LIFT = 0.18;
const GUST_PULL = 0.18;
const DRIFT_PULL = 0.09;
const GUST_STRENGTH_SHARE = 0.65;

const RIPPLE_SIZE = 0.1;

const RIPPLE_HEIGHT = 0.008;

const STEP_COUNT = 64;

const NORMAL_OFFSET = 0.02;

const ROLL_OCTAVES = 2;

const ROLL_FREQUENCY = 0.5;

const ROLL_SHARE = 0.35;

const STRENGTH_FREQUENCY = 0.8;

const GROUP_SPEED = 0.5;

const MIN_STRENGTH = 0.4;

const RIPPLE_WOBBLE_LENGTH = 190;
const RIPPLE_WOBBLE = 1.4;

const RIPPLE_ROLL_BEND = 6;

const RIPPLE_FADE_START = 15;
const RIPPLE_FADE_END = 60;

const REACH_FADE = 0.4;

const HAZE_FADE_LAG = 2;

const SWELL_SPAN = 10;

const MIN_SCALE = 0.1;
const MAX_SCALE = 40;

const HASH_DOMAIN_OFFSET = 1024;

const ROW_STRIDE = 4096;

const STRENGTH_OFFSET = [41.7, 23.9] as const;

const FIELD_TEXEL = 0.04;
const FIELD_BEHIND = 4;
const WEBGL2_MIN_TEXTURE_SIDE = 2048;
const FIELD_WIDTH = Math.min(
  Math.ceil((MAX_DISTANCE * 2 + 2) / FIELD_TEXEL),
  WEBGL2_MIN_TEXTURE_SIDE,
);
const FIELD_HEIGHT = Math.ceil((MAX_DISTANCE + 1 + FIELD_BEHIND) / FIELD_TEXEL);
const FIELD_SPAN = [FIELD_WIDTH * FIELD_TEXEL, FIELD_HEIGHT * FIELD_TEXEL] as const;

const PARALLAX_PIVOT = 8;

const INTRO_SECONDS = 3;

const INTRO_FRONT = 10;

const INTRO_HAZE = 0.2;

const INTRO_HAZE_SHARE = 0.5;

const DEGREES_TO_RADIANS = Math.PI / 180;

const MIN_SHADOW_STEPS = 4;
const MAX_SHADOW_STEPS = 12;
const SHADOW_DENSITY = 4;

const SHADOW_REACH = 12;

const SHADOW_EDGE = 0.052;

const SKYLIGHT_SHARE = 0.45;

const RIM_FOCUS = 4;

const GLINT_SIZE_MIN = 0.002;
const GLINT_SIZE_MAX = 0.2;

const GLINT_FOCUS = 148;

const GLINT_FADE_START = 250;
const GLINT_FADE_END = 700;

const GLINT_STRIDE = 2048;

const CANVAS_CENTER: readonly [number, number] = [0.5, 0.5];

const wrapInto = (value: TSLValue, count: number): TSLValue =>
  value.sub(floor(value.div(count)).mul(count));

const valueNoise = (point: TSLValue): TSLValue => {
  const shifted = point.add(HASH_DOMAIN_OFFSET);

  const cell = floor(shifted);
  const local = fract(shifted);

  const weight = local.mul(local).mul(local.mul(-2).add(3));

  const corner = (offsetX: number, offsetY: number) =>
    stableHash(
      wrapInto(cell.x.add(offsetX), ROW_STRIDE).add(
        wrapInto(cell.y.add(offsetY), ROW_STRIDE).mul(ROW_STRIDE),
      ),
    );

  const bottom = mix(corner(0, 0), corner(1, 0), weight.x);
  const top = mix(corner(0, 1), corner(1, 1), weight.x);

  return mix(bottom, top, weight.y);
};

const layeredNoise = (point: TSLValue): TSLValue => {
  let sum: TSLValue = float(0);
  let octavePoint = point;
  let amplitude = 1;
  let total = 0;

  for (let octave = 0; octave < ROLL_OCTAVES; octave += 1) {
    sum = sum.add(valueNoise(octavePoint).mul(amplitude));
    total += amplitude;
    amplitude *= 0.5;
    octavePoint = vec2(
      octavePoint.x.mul(0.8).sub(octavePoint.y.mul(0.6)),
      octavePoint.x.mul(0.6).add(octavePoint.y.mul(0.8)),
    )
      .mul(2)
      .add(vec2(17.3, 9.1));
  }

  return sum.div(total);
};

const windFrom = (angle: FloatUniform): TSLValue => {
  const windRadians = angle.mul(DEGREES_TO_RADIANS);

  return vec2(sin(windRadians), cos(windRadians));
};

const strengthDrift = (swellClock: FloatUniform, swellLength: TSLValue, wind: TSLValue): TSLValue =>
  wind.mul(swellClock.div(swellLength).mul(GROUP_SPEED * STRENGTH_FREQUENCY)).toVar();

interface FoldUniforms {
  stretch: FloatUniform;
  bend: FloatUniform;
  gather: FloatUniform;
  billow: FloatUniform;
  billowClock: FloatUniform;
}

function prepareFolds(folds: FoldUniforms, wind: TSLValue) {
  const time = folds.billowClock.mul(2 * Math.PI).toVar();

  return {
    wind,
    crest: vec2(wind.y, wind.x.negate()).toVar(),
    stretch: max(folds.stretch, 1).toVar(),
    bend: clamp(folds.bend, 0, 1).toVar(),
    gather: clamp(folds.gather, 0, 1).toVar(),
    billow: clamp(folds.billow, 0, 1).toVar(),
    needsShift: max(folds.gather, folds.billow).greaterThan(0).toVar(),
    time,
    driftTime: time.mul(DRIFT_RATE).toVar(),
  };
}

const surfaceFields = (
  worldPoint: TSLValue,
  swellLength: TSLValue,
  groupOffset: TSLValue,
  folds: ReturnType<typeof prepareFolds>,
): TSLValue => {
  const point = worldPoint.div(swellLength);
  const { crest } = folds;
  const along = dot(point, crest).toVar();
  const compressed = along.div(folds.stretch);
  const swellPoint = point.add(crest.mul(compressed.sub(along)));
  const roll = layeredNoise(swellPoint.mul(ROLL_FREQUENCY)).toVar();
  const strength = valueNoise(
    swellPoint
      .mul(STRENGTH_FREQUENCY)
      .add(vec2(...STRENGTH_OFFSET))
      .sub(groupOffset),
  ).toVar();

  const fields = vec3(roll, strength, 0).toVar();

  If(folds.needsShift, () => {
    const shift = roll.sub(0.5).mul(MEANDER).mul(folds.bend).toVar();
    const count = dot(point, folds.wind).add(shift).toVar();
    const frequency = (2 * Math.PI) / GROUP_LENGTH;
    const bow = sin(along.mul(frequency / 2)).mul(folds.bend);
    const gathered = sin(count.add(bow).mul(frequency)).mul(folds.gather).div(frequency);

    const drift = sin(
      along.mul(DRIFT_ALONG).sub(count.mul(DRIFT_ACROSS)).sub(folds.driftTime),
    ).toVar();
    const phase = along
      .mul(GUST_ALONG)
      .add(count.mul(GUST_ACROSS))
      .sub(folds.time)
      .add(drift)
      .toVar();
    const lift = sin(phase).mul(GUST_LIFT).add(drift.mul(DRIFT_LIFT)).add(0.5).toVar();
    const pull = cos(phase).mul(GUST_PULL).add(drift.mul(DRIFT_PULL)).mul(folds.billow);

    fields.assign(
      vec3(
        mix(roll, lift, folds.billow),
        mix(strength, lift, folds.billow.mul(GUST_STRENGTH_SHARE)),
        shift.add(gathered).add(pull),
      ),
    );
  });

  return fields;
};

const swellLengthFrom = (scale: FloatUniform): TSLValue =>
  float(SWELL_SPAN).div(clamp(scale, MIN_SCALE, MAX_SCALE));

const cameraSway = (parallaxCenter: Vector2Uniform, parallax: FloatUniform) => {
  const fullMotion = step(FULL_MOTION, getReducedMotionTimeScale());
  const towardCenter = clamp(vec2(-0.5, -0.5).add(parallaxCenter).mul(2), -1, 1);

  return { fullMotion, swayRight: towardCenter.x.mul(parallax).mul(fullMotion) };
};

const fieldCornerFor = (cameraWorld: TSLValue): TSLValue =>
  floor(cameraWorld.div(FIELD_TEXEL))
    .mul(FIELD_TEXEL)
    .sub(vec2(FIELD_SPAN[0] / 2, FIELD_BEHIND));

interface FieldPassInputs {
  folds: FoldUniforms;
  shaderContext: ShaderContextValue;
  scale: FloatUniform;
  swellClock: FloatUniform;
  angle: FloatUniform;
  travel: FloatUniform;
  parallax: FloatUniform;
  parallaxCenter: Vector2Uniform;
}

interface FieldPass {
  texture: Texture;
  dispose: () => void;
}

function createFieldPass({
  shaderContext,
  folds,
  scale,
  swellClock,
  angle,
  travel,
  parallax,
  parallaxCenter,
}: FieldPassInputs): FieldPass | null {
  const fieldNode = Fn(() => {
    const { swayRight } = cameraSway(parallaxCenter, parallax);
    const corner = fieldCornerFor(vec2(swayRight, travel));
    const worldPoint = uv()
      .mul(vec2(...FIELD_SPAN))
      .add(corner);

    const swellLength = swellLengthFrom(scale);

    const wind = windFrom(angle);
    const fields = surfaceFields(
      worldPoint,
      swellLength,
      strengthDrift(swellClock, swellLength, wind),
      prepareFolds(folds, wind),
    );

    return vec4(fields, 1);
  })();

  const pass = createTexturePass(shaderContext.renderer.three, fieldNode, {
    width: FIELD_WIDTH,
    height: FIELD_HEIGHT,
    type: HalfFloatType,
    filter: LinearFilter,
  });
  const fieldTexture = pass.texture;

  if (fieldTexture === null) return null;

  const removePrePass = shaderContext.registerPrePass(pass.render);

  return {
    texture: fieldTexture,
    dispose() {
      removePrePass();
      pass.dispose();
    },
  };
}

function useAirUniforms({
  sheen,
  sheenColor,
  haze,
  hazeColor,
}: Pick<SwellsShaderProps, 'sheen' | 'sheenColor' | 'haze' | 'hazeColor'>) {
  return {
    sheenUniform: useAnimatableUniform<number>(sheen),
    sheenColorUniform: useColorUniform(sheenColor),
    hazeUniform: useAnimatableUniform<number>(haze),
    hazeColorUniform: useColorUniform(hazeColor),
  };
}

function useMotionUniforms({
  glideSpeed,
  swellSpeed,
  parallax,
  parallaxCenter,
  isFullMotion,
}: Pick<SwellsShaderProps, 'glideSpeed' | 'swellSpeed' | 'parallax' | 'parallaxCenter'> & {
  isFullMotion: boolean;
}) {
  return {
    travelUniform: useAnimatableSpeed(glideSpeed),
    swellClock: useAnimatableSpeed(swellSpeed),
    parallaxUniform: useAnimatableUniform<number>(parallax),
    parallaxCenterUniform: useAnimatablePoint(
      parallax === 0 || !isFullMotion ? CANVAS_CENTER : parallaxCenter,
      { screenOrigin: true },
    ),
  };
}

function isSwellsStill({
  glideSpeed,
  swellSpeed,
}: Pick<SwellsShaderProps, 'glideSpeed' | 'swellSpeed'>): boolean {
  if (isSignal(glideSpeed) || isSignal(swellSpeed)) return false;

  return glideSpeed === 0 && swellSpeed === 0;
}

export interface SwellsShaderProps {
  altitude: AnimatableProp<number>;
  tilt: AnimatableProp<number>;
  fieldOfView: AnimatableProp<number>;
  scale: AnimatableProp<number>;
  relief: AnimatableProp<number>;
  sharpness: AnimatableProp<number>;
  angle: AnimatableProp<number>;
  ripples: AnimatableProp<number>;
  stretch: AnimatableProp<number>;
  bend: AnimatableProp<number>;
  gather: AnimatableProp<number>;
  lightAngle: AnimatableProp<number>;
  lightHeight: AnimatableProp<number>;
  color: string;
  shadowColor: string;
  sheen: AnimatableProp<number>;
  sheenFocus: AnimatableProp<number>;
  sheenStretch: AnimatableProp<number>;
  sheenColor: string;
  haze: AnimatableProp<number>;
  hazeColor: string;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
  glideSpeed: AnimatableProp<number>;
  swellSpeed: AnimatableProp<number>;
  billow: AnimatableProp<number>;
  billowSpeed: AnimatableProp<number>;
  parallax: AnimatableProp<number>;
  parallaxCenter: PositionProp;
  intro: boolean;
  shadows: AnimatableProp<number>;
  skylight: AnimatableProp<number>;
  rimGlow: AnimatableProp<number>;
  glints: AnimatableProp<number>;
  glintSize: AnimatableProp<number>;
}

export function SwellsShader({
  altitude,
  tilt,
  fieldOfView,
  scale,
  relief,
  sharpness,
  angle,
  ripples,
  stretch,
  bend,
  gather,
  lightAngle,
  lightHeight,
  color,
  shadowColor,
  sheen,
  sheenFocus,
  sheenStretch,
  sheenColor,
  haze,
  hazeColor,
  colorSpace,
  hueInterpolation,
  glideSpeed,
  swellSpeed,
  billow,
  billowSpeed,
  parallax,
  parallaxCenter,
  intro,
  shadows,
  skylight,
  rimGlow,
  glints,
  glintSize,
}: SwellsShaderProps) {
  const shaderContext = useShaderContext();

  const {
    progress: introUniform,
    isPlaying: isIntroPlaying,
    isFullMotion,
  } = useIntroClock({ intro, seconds: INTRO_SECONDS });

  const altitudeUniform = useAnimatableUniform<number>(altitude);
  const tiltUniform = useAnimatableUniform<number>(tilt);
  const fieldOfViewUniform = useAnimatableUniform<number>(fieldOfView);
  const scaleUniform = useAnimatableUniform<number>(scale);
  const reliefUniform = useAnimatableUniform<number>(relief);
  const sharpnessUniform = useAnimatableUniform<number>(sharpness);
  const angleUniform = useAnimatableUniform<number>(angle);
  const ripplesUniform = useAnimatableUniform<number>(ripples);
  const lightAngleUniform = useAnimatableUniform<number>(lightAngle);
  const lightHeightUniform = useAnimatableUniform<number>(lightHeight);
  const colorUniform = useColorUniform(color);
  const shadowColorUniform = useColorUniform(shadowColor);
  const { sheenUniform, sheenColorUniform, hazeUniform, hazeColorUniform } = useAirUniforms({
    sheen,
    sheenColor,
    haze,
    hazeColor,
  });
  const { travelUniform, swellClock, parallaxUniform, parallaxCenterUniform } = useMotionUniforms({
    glideSpeed,
    swellSpeed,
    parallax,
    parallaxCenter,
    isFullMotion,
  });

  const shadowsUniform = useAnimatableUniform<number>(shadows);
  const skylightUniform = useAnimatableUniform<number>(skylight);
  const rimGlowUniform = useAnimatableUniform<number>(rimGlow);
  const glintsUniform = useAnimatableUniform<number>(glints);
  const glintSizeUniform = useAnimatableUniform<number>(glintSize);
  const stretchUniform = useAnimatableUniform<number>(stretch);
  const bendUniform = useAnimatableUniform<number>(bend);
  const gatherUniform = useAnimatableUniform<number>(gather);
  const billowUniform = useAnimatableUniform<number>(billow);
  const gustRate = isSignal(billow) || billow > 0 ? billowSpeed : 0;
  const billowClock = useAnimatableSpeed(gustRate);
  const sheenFocusUniform = useAnimatableUniform<number>(sheenFocus);
  const sheenStretchUniform = useAnimatableUniform<number>(sheenStretch);

  useStaticSceneHint(
    !isIntroPlaying && gustRate === 0 && isSwellsStill({ glideSpeed, swellSpeed }),
  );

  const aspectNode = useAspectUniform();

  const meshRef = useRef<Mesh | null>(null);

  useEffect(() => {
    if (!shaderContext) return;

    const mesh = new Mesh(new PlaneGeometry(2, 2));

    meshRef.current = mesh;
    shaderContext.scene.add(mesh);

    return () => {
      meshRef.current = null;
      shaderContext.scene.remove(mesh);
      shaderContext.scheduler.requestRender();
      try {
        mesh.geometry.dispose();
      } catch {}
    };
  }, [shaderContext]);

  useEffect(() => {
    const mesh = meshRef.current;

    if (!shaderContext || !mesh) return;

    const folds = {
      stretch: stretchUniform,
      bend: bendUniform,
      gather: gatherUniform,
      billow: billowUniform,
      billowClock,
    };
    const fieldPass = createFieldPass({
      folds,
      shaderContext,
      scale: scaleUniform,
      swellClock,
      angle: angleUniform,
      travel: travelUniform,
      parallax: parallaxUniform,
      parallaxCenter: parallaxCenterUniform,
    });

    const swellsNode = Fn(() => {
      const sway = cameraSway(parallaxCenterUniform, parallaxUniform);
      const fullMotion = sway.fullMotion;
      const swayRight = sway.swayRight.toVar();
      const orbitTurn = atan(swayRight.negate().div(PARALLAX_PIVOT))
        .div(DEGREES_TO_RADIANS)
        .toVar();
      const camera = {
        aspect: aspectNode,
        altitude: altitudeUniform,
        tilt: tiltUniform,
        fieldOfView: fieldOfViewUniform,
        turn: { right: orbitTurn },
      };
      const ray = cameraRay(uv(), camera);

      const wind = windFrom(angleUniform).toVar();
      const windX = wind.x;
      const windZ = wind.y;
      const swellLength = swellLengthFrom(scaleUniform).toVar();
      const rippleLength = float(RIPPLE_SIZE);
      const sharpnessAmount = clamp(sharpnessUniform, 0, 1).toVar();
      const crestShare = mix(0.5, 1 - SLIP_FACE, sharpnessAmount).toVar();
      const fallShare = crestShare.oneMinus().toVar();
      const crestRounding = sharpnessAmount
        .mul(sharpnessAmount)
        .oneMinus()
        .mul(CREST_ROUNDING)
        .max(1e-4)
        .toVar();
      const crestRestore = float(1).div(crestRounding.mul(-0.25).add(1)).toVar();
      const rippleAmplitude = ripplesUniform.mul(RIPPLE_HEIGHT).toVar();
      const rippleReach = select(
        abs(rippleAmplitude).greaterThan(0),
        float(RIPPLE_FADE_END * RIPPLE_SIZE),
        float(0),
      ).toVar();

      const steepening = mix(float(1.5), float(2), sharpnessAmount).mul(crestRestore);
      const shortestFace = min(crestShare, fallShare).mul(swellLength);
      const limitedRelief = min(
        reliefUniform,
        shortestFace.mul(MAX_SLOPE * (1 + ROLL_SHARE)).div(steepening),
      ).toVar();

      const alongWind = (point: TSLValue) => point.x.mul(windX).add(point.y.mul(windZ));
      const acrossWind = (point: TSLValue) => point.x.mul(windZ).sub(point.y.mul(windX));

      const groupOffset = strengthDrift(swellClock, swellLength, wind);
      const inlineFolds = prepareFolds(folds, wind);
      const meander = select(
        inlineFolds.needsShift,
        float(0),
        inlineFolds.bend.mul(MEANDER),
      ).toVar();
      const crestPhase = fract(swellClock.div(swellLength)).toVar();
      const inlineFieldsAt = (worldPoint: TSLValue) =>
        surfaceFields(worldPoint, swellLength, groupOffset, inlineFolds);
      const cameraGround = vec2(swayRight, travelUniform).toVar();
      const fieldCorner = fieldCornerFor(cameraGround).toVar();
      const fieldUvAt = (worldPoint: TSLValue) =>
        worldPoint.sub(fieldCorner).div(vec2(...FIELD_SPAN));
      const coveredHalf = vec2(0.5 - 1.5 / FIELD_WIDTH, 0.5 - 1.5 / FIELD_HEIGHT);
      const leavesField = (from: TSLValue, to: TSLValue) => {
        const fromOvershoot = abs(fieldUvAt(from).sub(0.5)).sub(coveredHalf);
        const toOvershoot = abs(fieldUvAt(to).sub(0.5)).sub(coveredHalf);

        return step(
          0,
          max(max(fromOvershoot.x, fromOvershoot.y), max(toOvershoot.x, toOvershoot.y)),
        );
      };
      const fieldsAt = (worldPoint: TSLValue, inline: TSLValue) => {
        if (fieldPass === null) return inlineFieldsAt(worldPoint);

        const fields = vec3(0).toVar();

        If(inline.greaterThan(0.5), () => {
          fields.assign(inlineFieldsAt(worldPoint));
        }).Else(() => {
          const sample = texture(fieldPass.texture, fieldUvAt(worldPoint), float(0));

          fields.assign(sample.xyz);
        });

        return fields;
      };
      const rayDirection = vec3(ray.direction);
      const lowestGround = min(limitedRelief, 0).add(min(rippleAmplitude, 0));
      const lowestGroundAt = vec3(ray.origin)
        .y.sub(lowestGround)
        .div(max(rayDirection.y.negate(), 1e-4));
      const marchEnd = min(lowestGroundAt, MAX_DISTANCE);
      const marchInline = leavesField(
        cameraGround,
        cameraGround.add(vec2(rayDirection.x, rayDirection.z).mul(marchEnd)),
      ).toVar();

      const introProgress = max(introUniform, fullMotion.oneMinus()).toVar();
      const frontLeft = introProgress.oneMinus();
      const frontEased = frontLeft.mul(frontLeft).mul(frontLeft).oneMinus();
      const riseFront = mix(MAX_DISTANCE, -INTRO_FRONT, frontEased).toVar();
      const riseFrontEnd = riseFront.add(INTRO_FRONT).toVar();

      const heightAt = (
        groundPoint: TSLValue,
        includeRipples = true,
        inline: TSLValue = marchInline,
      ) => {
        const worldPoint = groundPoint.add(cameraGround).toVar();

        const swellPoint = worldPoint.div(swellLength);

        const fields = fieldsAt(worldPoint, inline).toVar();
        const roll = fields.x;
        const strength = fields.y;

        const shift = fields.z.add(roll.sub(0.5).mul(meander));
        const withinSwell = fract(alongWind(swellPoint).sub(crestPhase).add(shift));

        const rise = withinSwell.div(crestShare);
        const fall = withinSwell.oneMinus().div(fallShare);
        const toRise = clamp(fall.sub(rise).div(crestRounding).mul(0.5).add(0.5), 0, 1);
        const ridge = mix(fall, rise, toRise)
          .sub(crestRounding.mul(toRise).mul(toRise.oneMinus()))
          .mul(crestRestore)
          .toVar();

        const round = ridge.mul(ridge).mul(ridge.mul(-2).add(3));
        const sharp = ridge.mul(ridge);
        const profile = mix(round, sharp, sharpnessAmount);

        const distance = length(groundPoint).toVar();
        const risen = smoothstep(riseFront, riseFrontEnd, distance).toVar();
        const swells = profile
          .mul(mix(MIN_STRENGTH, 1, strength))
          .add(roll.mul(ROLL_SHARE))
          .div(1 + ROLL_SHARE)
          .mul(limitedRelief)
          .mul(risen);

        if (!includeRipples) return swells;

        const surface = swells.toVar();

        If(distance.lessThan(rippleReach), () => {
          const ripplePoint = worldPoint.div(rippleLength).toVar();
          const ripplePhase = alongWind(ripplePoint)
            .add(
              sin(acrossWind(ripplePoint).mul((Math.PI * 2) / RIPPLE_WOBBLE_LENGTH)).mul(
                RIPPLE_WOBBLE,
              ),
            )
            .add(roll.mul(RIPPLE_ROLL_BEND));
          const wave = sin(ripplePhase.mul(Math.PI * 2))
            .mul(0.5)
            .add(0.5);

          const fade = smoothstep(
            RIPPLE_FADE_START,
            RIPPLE_FADE_END,
            distance.div(rippleLength),
          ).oneMinus();

          surface.addAssign(wave.mul(rippleAmplitude).mul(fade).mul(risen));
        });

        return surface;
      };

      const maxHeight = max(limitedRelief, 0).add(max(rippleAmplitude, 0)).toVar();

      const lowestRayHeight = vec3(ray.origin).y.add(min(rayDirection.y, 0).mul(MAX_DISTANCE));

      Discard(lowestRayHeight.greaterThan(maxHeight));

      const march = marchHeightMap(ray, heightAt, {
        steps: STEP_COUNT,
        maxDistance: MAX_DISTANCE,
        stepScale: STEP_SCALE,
        normalOffset: NORMAL_OFFSET,
        maxHeight,
      });

      const lightAngleRadians = lightAngleUniform.mul(DEGREES_TO_RADIANS);
      const lightHeightRadians = lightHeightUniform.mul(DEGREES_TO_RADIANS);
      const level = cos(lightHeightRadians);
      const lightDirection = vec3(
        sin(lightAngleRadians).mul(level),
        sin(lightHeightRadians),
        cos(lightAngleRadians).mul(level),
      );

      const lightFacing = dot(march.normal, lightDirection).toVar();

      const shadowStrength = clamp(shadowsUniform, 0, 1).toVar();
      const sunlit = float(1).toVar();

      If(shadowStrength.greaterThan(0), () => {
        If(lightFacing.greaterThan(0), () => {
          const start = vec3(march.position).toVar();
          const toLight = vec3(lightDirection).toVar();
          const reach = clamp(
            limitedRelief.sub(start.y).div(max(toLight.y, 1e-4)),
            0,
            SHADOW_REACH,
          ).toVar();

          const shadowStart = vec2(start.x, start.z).add(cameraGround).toVar();
          const shadowInline = leavesField(
            shadowStart,
            shadowStart.add(vec2(toLight.x, toLight.z).mul(reach)),
          ).toVar();

          const span = reach.mul(abs(level)).div(swellLength);
          const steps = clamp(
            sqrt(span).mul(SHADOW_DENSITY),
            MIN_SHADOW_STEPS,
            MAX_SHADOW_STEPS,
          ).toVar();

          Loop(MAX_SHADOW_STEPS, ({ i }: { i: TSLValue }) => {
            const share = min(float(i).add(1).div(steps), 1).toVar();
            const along = reach.mul(share).mul(share).toVar();
            const point = start.add(toLight.mul(along)).toVar();
            const clearance = point.y.sub(heightAt(vec2(point.x, point.z), false, shadowInline));

            sunlit.assign(min(sunlit, clearance.div(max(along, 1e-4).mul(SHADOW_EDGE))));

            If(sunlit.lessThan(0), () => {
              Break();
            });
            If(share.greaterThanEqual(1), () => {
              Break();
            });
          });
        });
      });

      const sunShare = mix(1, smoothstep(0, 1, sunlit), shadowStrength).toVar();
      const sunFacing = max(lightFacing, 0).mul(sunShare);

      const skyFacing = lightFacing
        .mul(0.5)
        .add(0.5)
        .mul(clamp(skylightUniform, 0, 1))
        .mul(SKYLIGHT_SHARE);
      const facing = sunFacing.add(skyFacing.mul(sunFacing.oneMinus()));

      const lab = colorSpace === 'oklab';
      const swatch = (tint: ReturnType<typeof useColorUniform>) =>
        lab ? linearToOklab(vec3(tint)) : vec3(tint);
      const blend = (from: TSLValue, to: TSLValue, amount: TSLValue) =>
        lab ? mix(from, to, amount) : mixColor(from, to, amount, colorSpace, hueInterpolation);
      const sheenTint = swatch(sheenColorUniform).toVar();
      const diffuse = blend(swatch(shadowColorUniform), swatch(colorUniform), facing);

      const toCamera = vec3(ray.direction).negate();
      const halfway = lightDirection.add(toCamera).normalize().toVar();
      const mirror = max(dot(march.normal, halfway), 0);
      const lit = smoothstep(0, 0.15, lightFacing).toVar();

      const glint = float(0).toVar();

      If(glintsUniform.greaterThan(0), () => {
        const grainSize = clamp(glintSizeUniform, GLINT_SIZE_MIN, GLINT_SIZE_MAX).toVar();
        const grainPoint = vec2(march.position.x, march.position.z)
          .add(cameraGround)
          .div(grainSize)
          .toVar();
        const grainCell = floor(grainPoint).toVar();
        const grainSeed = wrapInto(grainCell.x, GLINT_STRIDE)
          .add(wrapInto(grainCell.y, GLINT_STRIDE).mul(GLINT_STRIDE))
          .toVar();
        const grainTurn = stableHash(grainSeed)
          .mul(Math.PI * 2)
          .toVar();
        const grainUp = stableHash(grainSeed.add(GLINT_STRIDE * GLINT_STRIDE)).toVar();
        const grainLevel = sqrt(grainUp.mul(grainUp).oneMinus()).toVar();
        const grainNormal = vec3(
          cos(grainTurn).mul(grainLevel),
          grainUp,
          sin(grainTurn).mul(grainLevel),
        );
        const grainDisc = smoothstep(0.15, 0.5, length(fract(grainPoint).sub(0.5))).oneMinus();
        const grainFade = smoothstep(
          GLINT_FADE_START,
          GLINT_FADE_END,
          march.distance.div(grainSize),
        ).oneMinus();

        glint.assign(
          max(dot(grainNormal, halfway), 0)
            .pow(GLINT_FOCUS)
            .mul(grainDisc)
            .mul(grainFade)
            .mul(lit)
            .mul(sunShare)
            .mul(clamp(glintsUniform, 0, 1)),
        );
      });

      const focus = max(sheenFocusUniform, 1).toVar();
      const reflection = float(0).toVar();

      If(sheenStretchUniform.greaterThan(1), () => {
        const fiber = cross(march.normal, vec3(windX, 0, windZ)).normalize();
        const along = dot(halfway, fiber);

        const width = sheenStretchUniform;
        const restored = float(1).div(width.mul(width)).oneMinus();
        const alignment = mirror.mul(mirror).add(along.mul(along).mul(restored));

        reflection.assign(min(alignment, 1).pow(focus.mul(0.5)));
      }).Else(() => {
        reflection.assign(mirror.pow(focus));
      });

      const sheenHighlight = reflection
        .mul(lit)
        .mul(sunShare)
        .mul(clamp(sheenUniform, 0, 1));

      const highlight = max(sheenHighlight, glint);

      const sheened = blend(diffuse, sheenTint, highlight);

      const edgeOn = max(dot(march.normal, toCamera), 0)
        .oneMinus()
        .pow(RIM_FOCUS)
        .mul(clamp(rimGlowUniform, 0, 1));
      const surface = blend(sheened, sheenTint, edgeOn);

      const descent = vec3(ray.direction).y.negate();
      const coverage = max(march.hit, step(1e-4, descent));

      const settledHaze = max(hazeUniform, 0);
      const hazeLeft = clamp(introProgress.div(INTRO_HAZE_SHARE), 0, 1).oneMinus();
      const clearedShare = hazeLeft.mul(hazeLeft).mul(hazeLeft).oneMinus();
      const hazeNow = mix(max(settledHaze, INTRO_HAZE), settledHaze, clearedShare);
      const hazeDepth = hazeNow.mul(march.distance).toVar();
      const hazeBlend = hazeDepth.mul(hazeDepth).negate().exp().oneMinus();
      const tinted = blend(surface, swatch(hazeColorUniform), hazeBlend);
      const hazed = lab ? oklabToLinear(tinted) : tinted;
      const fadeDepth = hazeDepth.div(HAZE_FADE_LAG);
      const clearAir = fadeDepth.mul(fadeDepth).negate().exp();

      const withinReach = smoothstep(
        MAX_DISTANCE * (1 - REACH_FADE),
        MAX_DISTANCE,
        march.distance,
      ).oneMinus();

      return vec4(hazed, coverage.mul(clearAir).mul(withinReach));
    })();

    const material = new MeshBasicNodeMaterial();

    material.transparent = true;
    material.colorNode = swellsNode;
    mesh.material = material;

    shaderContext.scheduler.requestRender();

    return () => {
      fieldPass?.dispose();
      try {
        material.dispose();
      } catch {}
    };
  }, [
    shaderContext,
    altitudeUniform,
    tiltUniform,
    fieldOfViewUniform,
    scaleUniform,
    reliefUniform,
    sharpnessUniform,
    ripplesUniform,
    lightAngleUniform,
    lightHeightUniform,
    colorUniform,
    shadowColorUniform,
    sheenUniform,
    sheenColorUniform,
    hazeUniform,
    colorSpace,
    hueInterpolation,
    angleUniform,
    hazeColorUniform,
    travelUniform,
    swellClock,
    parallaxUniform,
    parallaxCenterUniform,
    introUniform,
    aspectNode,
    shadowsUniform,
    skylightUniform,
    rimGlowUniform,
    glintsUniform,
    glintSizeUniform,
    stretchUniform,
    bendUniform,
    gatherUniform,
    billowUniform,
    billowClock,
    sheenFocusUniform,
    sheenStretchUniform,
  ]);

  return null;
}
