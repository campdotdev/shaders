'use client';

import { useEffect, useMemo } from 'react';

import {
  abs,
  float,
  floor,
  length,
  max,
  mix,
  screenSize,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec4,
} from 'three/tsl';
import { Vector4 } from 'three/webgpu';

import { stableHash, stableHashUint } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useBasePassUv } from '../../react/hooks/use-base-pass-uv/use-base-pass-uv.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { parseColor } from '../shared/color.js';
import { isLedWallStatic } from './static.js';

export interface LedWallShaderProps {
  spacing: AnimatableProp<number>;
  dotSize: AnimatableProp<number>;
  bleed: AnimatableProp<number>;
  panelColor: string | undefined;
  variation: AnimatableProp<number>;
  flicker: AnimatableProp<number>;
  speed: AnimatableProp<number>;
  swellCenter: PositionProp;
  swellRadius: AnimatableProp<number>;
  swell: AnimatableProp<number>;
}

const RIM_SOFTNESS_PX = 0.7;

const MIN_SWELL_RADIUS = 1e-4;

const SWELL_CENTER_PARKED = [0.5, 2] as const;

const GAMMA = 2.2;

export function LedWallShader({
  spacing,
  dotSize,
  bleed,
  panelColor,
  variation,
  flicker,
  speed,
  swellCenter,
  swellRadius,
  swell,
}: LedWallShaderProps) {
  const spacingUniform = useAnimatableUniform(spacing);
  const dotSizeUniform = useAnimatableUniform(dotSize);
  const bleedUniform = useAnimatableUniform(bleed);
  const variationUniform = useAnimatableUniform(variation);
  const flickerUniform = useAnimatableUniform(flicker);
  const phaseUniform = useAnimatableSpeed(speed);
  const swellCenterUniform = useAnimatablePoint(swellCenter, {
    cursorInitial: SWELL_CENTER_PARKED,
  });
  const swellRadiusUniform = useAnimatableUniform(swellRadius);
  const swellUniform = useAnimatableUniform(swell);

  useStaticSceneHint(isLedWallStatic({ flicker, speed, swell, swellCenter }));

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

  const panelVec = useMemo(() => new Vector4(0, 0, 0, 0), []);
  const panelUniform = useMemo(() => uniform(panelVec), [panelVec]);

  useEffect(() => {
    if (panelColor === undefined) {
      panelVec.set(0, 0, 0, 0);
    } else {
      const [red, green, blue] = parseColor(panelColor);

      panelVec.set(red, green, blue, 1);
    }

    shaderContext?.scheduler.requestRender();
  }, [panelColor, panelVec, shaderContext]);

  useBasePassUv(
    (coordinate) => {
      const cellPx = spacingUniform.mul(dprUniform).max(1);
      const pixel = coordinate.mul(screenSize);
      const snapped = floor(pixel.div(cellPx)).add(0.5).mul(cellPx);

      return snapped.div(screenSize);
    },
    [spacingUniform, dprUniform],
  );

  usePostProcessPass(
    (input) => {
      const cellPx = spacingUniform.mul(dprUniform).max(1);
      const pixel = uv().mul(screenSize);
      const cellCoord = pixel.div(cellPx);
      const cellIndex = floor(cellCoord);
      const cellLocal = cellCoord.sub(cellIndex).sub(0.5);

      const cellSeed = stableHashUint(
        cellIndex.x.toUint().add(stableHashUint(cellIndex.y.toUint())),
      );
      const levelSeed = stableHashUint(cellSeed);
      const levelRandom = stableHash(levelSeed);
      const phaseSeed = stableHashUint(levelSeed);
      const phaseRandom = stableHash(phaseSeed);
      const tempoRandom = stableHash(stableHashUint(phaseSeed));

      const staticLevel = levelRandom.mul(variationUniform.clamp(0, 1)).oneMinus();
      const tempo = tempoRandom.mul(0.4).add(0.8);
      const breath = sin(phaseUniform.mul(tempo).add(phaseRandom.mul(Math.PI * 2)))
        .mul(0.5)
        .add(0.5);
      const flickerTerm = breath.mul(flickerUniform).oneMinus();
      const brightness = staticLevel.mul(flickerTerm);

      const displayBrightness = brightness.max(0).pow(GAMMA);

      const cellCenterPx = cellIndex.add(0.5).mul(cellPx);
      const cellCenterUv = cellCenterPx.div(screenSize);
      const toSwellCenter = cellCenterUv.sub(swellCenterUniform);
      const swellDistance = length(vec2(toSwellCenter.x.mul(aspectUniform), toSwellCenter.y));
      const nearSwellCenter = smoothstep(
        float(0),
        swellRadiusUniform.max(MIN_SWELL_RADIUS),
        swellDistance,
      ).oneMinus();

      const halfEdge = dotSizeUniform
        .mul(dprUniform)
        .div(cellPx)
        .mul(0.5)
        .mul(nearSwellCenter.mul(swellUniform).add(1))
        .min(0.5);

      const squareDistance = max(abs(cellLocal.x), abs(cellLocal.y)).sub(halfEdge);

      const rim = float(RIM_SOFTNESS_PX).div(cellPx);
      const dotMask = smoothstep(rim.negate(), rim, squareDistance).oneMinus();

      const factor = mix(bleedUniform, displayBrightness, dotMask);

      const panel = vec4(0, 0, 0, 0).add(panelUniform);
      const sceneOverPanel = vec4(input).add(panel.mul(input.a.oneMinus()));

      return mix(panel, sceneOverPanel, factor);
    },
    [
      spacingUniform,
      dotSizeUniform,
      bleedUniform,
      variationUniform,
      flickerUniform,
      phaseUniform,
      swellUniform,
      swellCenterUniform,
      swellRadiusUniform,
      aspectUniform,
      dprUniform,
      panelUniform,
    ],
  );

  return null;
}
