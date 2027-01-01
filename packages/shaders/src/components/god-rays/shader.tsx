'use client';

import { useEffect } from 'react';

import {
  abs,
  atan2,
  cos,
  dot,
  float,
  floor,
  Fn,
  fract,
  length,
  mix,
  sin,
  smoothstep,
  step,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, type Node, PlaneGeometry } from 'three/webgpu';

import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useColorUniforms } from '../../react/hooks/use-color-uniforms/use-color-uniforms.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';

type TSLValue = ShaderNodeObject<Node>;

export interface GodRaysShaderProps {
  colors: string[];
  center: PositionProp;
  angle: AnimatableProp<number>;
  spread: AnimatableProp<number>;
  radius: AnimatableProp<number>;
  density: AnimatableProp<number>;
  diffusion: AnimatableProp<number>;
  patchiness: AnimatableProp<number>;
  glowRadius: AnimatableProp<number>;
  glowIntensity: AnimatableProp<number>;
  intensity: AnimatableProp<number>;
  speed: AnimatableProp<number>;
}

const DEFAULT_CENTER: readonly [number, number] = [0.5, -0.05];

const DENSITY_TO_CIRCLE = 1 / (2 * Math.PI);

const FIELD_A_ANGULAR = 5;
const FIELD_B_ANGULAR = 4;

const FIELD_A_RADIAL = 2.0;
const FIELD_B_RADIAL = 1.0;

const FLOW_A = 0.6;
const FLOW_B = 0.4;

const EXP_SOFT = 1.2;
const EXP_DEFINED = 4.0;

const PATCH_SCALE = 6;

const GLOW_SIZE_SCALE = 3.3;

const GLOW_CURVE = 0.3;

const GLOW_SHARPEN = 5;

const GLOW_RAY_BOOST = 4;

const CONE_FEATHER_FRACTION = 0.35;

const FALLOFF_START = 0.35;

const MIN_RADIUS = 1e-4;

const CORE_FADE = 0.06;

const SOFT_CLIP_GAIN = 1.57;

const LAYER_ROTATION = 1.0;

const LAYER_FREQ_JITTER = [1.0, 1.35, 0.8, 1.6, 1.15];

const LAYER_RADIAL_STEP = 0.4;

const hash3 = (point: TSLValue): TSLValue => {
  const spread = fract(point.mul(0.1031));
  const mixed = spread.add(dot(spread, vec3(spread.z, spread.y, spread.x).add(31.32)));

  return fract(mixed.x.add(mixed.y).mul(mixed.z));
};

const valueNoise3 = (point: TSLValue): TSLValue => {
  const cell = floor(point);
  const local = fract(point);
  const fade = local.mul(local).mul(float(3).sub(local.mul(2)));
  const corner = (x: number, y: number, z: number): TSLValue => hash3(cell.add(vec3(x, y, z)));

  const bottom = mix(
    mix(corner(0, 0, 0), corner(1, 0, 0), fade.x),
    mix(corner(0, 1, 0), corner(1, 1, 0), fade.x),
    fade.y,
  );
  const top = mix(
    mix(corner(0, 0, 1), corner(1, 0, 1), fade.x),
    mix(corner(0, 1, 1), corner(1, 1, 1), fade.x),
    fade.y,
  );

  return mix(bottom, top, fade.z);
};

export function GodRaysShader({
  colors,
  center,
  angle,
  spread,
  radius,
  density,
  diffusion,
  patchiness,
  glowRadius,
  glowIntensity,
  intensity,
  speed,
}: GodRaysShaderProps) {
  const shaderContext = useShaderContext();

  const { colorUniforms } = useColorUniforms(colors);

  const isStatic = typeof speed === 'number' && speed === 0;

  useStaticSceneHint(isStatic);

  const angleUniform = useAnimatableUniform<number>(angle);
  const spreadUniform = useAnimatableUniform<number>(spread);
  const radiusUniform = useAnimatableUniform<number>(radius);
  const densityUniform = useAnimatableUniform<number>(density);
  const diffusionUniform = useAnimatableUniform<number>(diffusion);
  const patchinessUniform = useAnimatableUniform<number>(patchiness);
  const glowRadiusUniform = useAnimatableUniform<number>(glowRadius);
  const glowIntensityUniform = useAnimatableUniform<number>(glowIntensity);
  const intensityUniform = useAnimatableUniform<number>(intensity);
  const phaseUniform = useAnimatableSpeed(speed);

  const centerUniform = useAnimatablePoint(center, {
    screenOrigin: true,
    cursorInitial: DEFAULT_CENTER,
  });

  const aspectNode = useAspectUniform();

  useEffect(() => {
    if (!shaderContext) return;

    const material = new MeshBasicNodeMaterial();

    const layerColors = colorUniforms();

    material.transparent = true;
    material.premultipliedAlpha = true;

    const godRaysNode = Fn(() => {
      const centered = uv().sub(centerUniform);
      const corrected = vec2(centered.x.mul(aspectNode), centered.y);

      const halfDiagonal = length(vec2(aspectNode.mul(0.5), 0.5));
      const dist = length(corrected).div(halfDiagonal);

      const theta = atan2(corrected.y, corrected.x);

      const aimRadians = angleUniform.mul(Math.PI / 180);
      const halfSpread = spreadUniform.mul(Math.PI / 360);
      const offTurns = theta.sub(aimRadians).mul(1 / (2 * Math.PI));
      const offAngle = abs(fract(offTurns.add(0.5)).sub(0.5)).mul(2 * Math.PI);

      const feather = halfSpread.mul(CONE_FEATHER_FRACTION).max(1e-4);
      const coneEdge = smoothstep(halfSpread.sub(feather), halfSpread, offAngle).oneMinus();

      const coneMask = mix(coneEdge, float(1), step(359.99, spreadUniform));

      const reach = radiusUniform.max(MIN_RADIUS);
      const radialMask = smoothstep(reach.mul(FALLOFF_START), reach, dist).oneMinus();

      const coreMask = smoothstep(0, CORE_FADE, dist);
      const beamMask = coneMask.mul(radialMask);

      const glowEdge = glowRadiusUniform.mul(GLOW_SIZE_SCALE).max(1e-6);
      const glowShape = glowIntensityUniform
        .max(0)
        .pow(GLOW_CURVE)
        .mul(smoothstep(glowEdge.mul(0.02), glowEdge, dist.mul(3)).oneMinus())
        .pow(GLOW_SHARPEN);

      const exponent = mix(float(EXP_SOFT), float(EXP_DEFINED), diffusionUniform.oneMinus());

      const fieldBRadialRate = patchinessUniform.mul(PATCH_SCALE).add(1).mul(FIELD_B_RADIAL);

      let accumRgb: TSLValue = vec3(0);
      let accumAlpha: TSLValue = float(0);

      layerColors.forEach((layerColor, layerIndex) => {
        const layerTheta = theta.add(layerIndex * LAYER_ROTATION);
        const frequencyJitter = LAYER_FREQ_JITTER[layerIndex] ?? 1;
        const circleA = densityUniform.mul(FIELD_A_ANGULAR * frequencyJitter * DENSITY_TO_CIRCLE);
        const circleB = densityUniform.mul(FIELD_B_ANGULAR * frequencyJitter * DENSITY_TO_CIRCLE);

        const layerRadialRateA = FIELD_A_RADIAL * (1 + LAYER_RADIAL_STEP * layerIndex);

        const fieldA = valueNoise3(
          vec3(
            cos(layerTheta).mul(circleA),
            sin(layerTheta).mul(circleA),
            dist.mul(layerRadialRateA).sub(phaseUniform.mul(FLOW_A)),
          ),
        ).pow(exponent);
        const fieldB = valueNoise3(
          vec3(
            cos(layerTheta).mul(circleB),
            sin(layerTheta).mul(circleB),
            dist.mul(fieldBRadialRate).sub(phaseUniform.mul(FLOW_B)),
          ),
        ).pow(exponent);

        const product = fieldA.mul(fieldB);

        const fadedRay = product.mul(coreMask);
        const glowingRay = fadedRay
          .add(fadedRay.mul(GLOW_RAY_BOOST).add(1).mul(glowShape))
          .clamp(0, 1);
        const ray = glowingRay.mul(beamMask);

        const sourceRgb = vec3(layerColor).mul(ray);

        accumRgb = accumRgb.add(sourceRgb);
        accumAlpha = accumAlpha.add(ray.mul(accumAlpha.oneMinus()));
      });

      const shaped = smoothstep(
        0,
        1.1,
        vec4(accumRgb, accumAlpha).mul(SOFT_CLIP_GAIN).mul(intensityUniform),
      );

      return vec4(shaped.rgb, shaped.a.clamp(0, 1));
    })();

    material.colorNode = godRaysNode;

    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    shaderContext.scene.add(mesh);

    return () => {
      shaderContext.scene.remove(mesh);
      try {
        material.dispose();
      } catch {}
      try {
        mesh.geometry.dispose();
      } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    shaderContext,
    colors.length,
    angleUniform,
    spreadUniform,
    radiusUniform,
    densityUniform,
    diffusionUniform,
    patchinessUniform,
    glowRadiusUniform,
    glowIntensityUniform,
    intensityUniform,
    phaseUniform,
    centerUniform,
    aspectNode,
  ]);

  return null;
}
