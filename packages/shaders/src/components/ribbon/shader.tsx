'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';

import { exp, max, texture, uniform, uv, vec4 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, type Texture, Vector3 } from 'three/webgpu';

import { linearSrgbToOklab } from '../../primitives/color-space/cpu-convert.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useIntroClock } from '../../react/hooks/use-intro-clock/use-intro-clock.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { parseColor } from '../shared/color.js';
import { INTRO_SECONDS, INTRO_STAGGER } from './intro.js';
import { createPulseSlots } from './pulses.js';
import { createStrandPass } from './strands.js';
import { useHoverPulses } from './use-hover-pulses.js';

const DRIFT_PACE = 0.15;

const STRIPE_PACE = 0.08;

const EXPOSURE = 1.2;

const PEAK = 2.5;

const INK_DENSITY = 4;

const SAMPLE_COUNT = 361;

const isStill = (rate: AnimatableProp<number>) => typeof rate === 'number' && rate === 0;

export type RibbonMode = 'glow' | 'ink';

function useRibbonPalette(colors: readonly [string, string]) {
  const shaderContext = useShaderContext();

  const palette = useMemo(
    () => ({ first: uniform(new Vector3()), second: uniform(new Vector3()) }),
    [],
  );

  const [firstColor, secondColor] = colors;

  useEffect(() => {
    palette.first.value.set(...linearSrgbToOklab(...parseColor(firstColor)));
    palette.second.value.set(...linearSrgbToOklab(...parseColor(secondColor)));
    shaderContext?.scheduler.requestRender();
  }, [shaderContext, palette, firstColor, secondColor]);

  return palette;
}

function useRibbonQuad() {
  const shaderContext = useShaderContext();
  const meshRef = useRef<Mesh | null>(null);

  useEffect(() => {
    if (!shaderContext) return;

    const mesh = new Mesh(new PlaneGeometry(2, 2));

    mesh.visible = false;
    meshRef.current = mesh;
    shaderContext.scene.add(mesh);

    return () => {
      meshRef.current = null;
      shaderContext.scene.remove(mesh);
      mesh.geometry.dispose();
    };
  }, [shaderContext]);

  return meshRef;
}

function createQuadMaterial(mode: RibbonMode, strandTexture: Texture): MeshBasicNodeMaterial {
  const texel = texture(strandTexture, uv().flipY());
  const summed = max(texel.rgb, 0);
  const energy = max(texel.a, 0);

  const material = new MeshBasicNodeMaterial();

  material.transparent = true;
  material.premultipliedAlpha = true;

  if (mode === 'glow') {
    const light = exp(summed.negate().mul(EXPOSURE)).oneMinus().mul(PEAK);

    material.colorNode = vec4(light, 0);
  } else {
    const coverage = exp(energy.negate().mul(INK_DENSITY)).oneMinus();

    const inkColor = summed.div(max(energy, 0.0001));

    material.colorNode = vec4(inkColor.mul(coverage), coverage);
  }

  return material;
}

export interface RibbonShaderProps {
  strandCount: number;
  strandWidth: AnimatableProp<number>;
  colors: readonly [string, string];
  stripeCount: AnimatableProp<number>;
  stripeDrift: AnimatableProp<number>;
  mode: RibbonMode;
  width: AnimatableProp<number>;
  swing: AnimatableProp<number>;
  wavelength: AnimatableProp<number>;
  angle: AnimatableProp<number>;
  twist: AnimatableProp<number>;
  curl: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  twistRoll: AnimatableProp<number>;
  depthContrast: AnimatableProp<number>;
  hoverPulse: boolean;
  pressPulse: boolean;
  intro: boolean;
}

export function RibbonShader({
  strandCount,
  strandWidth,
  colors,
  stripeCount,
  stripeDrift,
  mode,
  width,
  swing,
  wavelength,
  angle,
  twist,
  curl,
  speed,
  twistRoll,
  depthContrast,
  hoverPulse,
  pressPulse,
  intro,
}: RibbonShaderProps) {
  const shaderContext = useShaderContext();

  const strandWidthUniform = useAnimatableUniform<number>(strandWidth);
  const widthUniform = useAnimatableUniform<number>(width);
  const swingUniform = useAnimatableUniform<number>(swing);
  const wavelengthUniform = useAnimatableUniform<number>(wavelength);
  const angleUniform = useAnimatableUniform<number>(angle);
  const twistUniform = useAnimatableUniform<number>(twist);
  const curlUniform = useAnimatableUniform<number>(curl);
  const depthContrastUniform = useAnimatableUniform<number>(depthContrast);
  const stripeCountUniform = useAnimatableUniform<number>(stripeCount);

  const palette = useRibbonPalette(colors);

  const driftPhase = useAnimatableSpeed(speed);
  const twistPhase = useAnimatableSpeed(twistRoll);
  const stripePhase = useAnimatableSpeed(stripeDrift);

  const { progress: introProgress, isPlaying: isIntroPlaying } = useIntroClock({
    intro,
    seconds: INTRO_SECONDS + INTRO_STAGGER,
  });

  useStaticSceneHint(!isIntroPlaying && [speed, twistRoll, stripeDrift].every(isStill));

  const pulses = useMemo(() => createPulseSlots(), []);

  const phasesNow = useCallback(
    () => ({ driftPhase: driftPhase.value * DRIFT_PACE, twistPhase: twistPhase.value }),
    [driftPhase, twistPhase],
  );

  const resize = useResize();

  useHoverPulses({
    enabled: hoverPulse,
    pressEnabled: pressPulse,
    pulses,
    resize,
    angle: angleUniform,
    swing: swingUniform,
    width: widthUniform,
    curl: curlUniform,
    phasesNow,
  });

  const meshRef = useRibbonQuad();

  useEffect(() => {
    const mesh = meshRef.current;

    if (!shaderContext || !mesh) return;

    const strands = createStrandPass({
      shaderContext,
      resize,
      strandCount,
      sampleCount: SAMPLE_COUNT,
      shape: {
        strandWidth: strandWidthUniform,
        width: widthUniform,
        swing: swingUniform,
        wavelength: wavelengthUniform,
        angle: angleUniform,
        twist: twistUniform,
        curl: curlUniform,
        depthContrast: depthContrastUniform,
      },
      stripes: {
        first: palette.first,
        second: palette.second,
        stripeCount: stripeCountUniform,
        drift: stripePhase.mul(STRIPE_PACE),
      },
      driftPhase: driftPhase.mul(DRIFT_PACE),
      twistPhase,
      pulses,
      introProgress,
    });

    if (strands === null) return;

    const material = createQuadMaterial(mode, strands.texture);

    mesh.material = material;
    mesh.visible = true;

    return () => {
      mesh.visible = false;
      try {
        material.dispose();
      } catch {}
      strands.dispose();
    };
  }, [
    shaderContext,
    meshRef,
    resize,
    strandCount,
    mode,
    strandWidthUniform,
    widthUniform,
    swingUniform,
    wavelengthUniform,
    angleUniform,
    twistUniform,
    curlUniform,
    depthContrastUniform,
    stripeCountUniform,
    palette,
    driftPhase,
    twistPhase,
    stripePhase,
    pulses,
    introProgress,
  ]);

  return null;
}
