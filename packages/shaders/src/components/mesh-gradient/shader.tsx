'use client';

import { useEffect } from 'react';

import { abs, cos, pow, sign, sin, smoothstep, uv, vec2, vec4 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

import {
  type ColorSpace,
  elapsedTime,
  type HueInterpolation,
  mixColor,
  simplexNoise,
} from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useColorUniform } from '../../react/hooks/use-color-uniform/use-color-uniform.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import type { Palette } from '../shared/color.js';

export interface MeshGradientShaderProps {
  speed: AnimatableProp<number>;
  frequency: AnimatableProp<number>;
  amplitude: AnimatableProp<number>;
  cycleSpeed: AnimatableProp<number>;
  cycleEase: AnimatableProp<number>;
  palettes: [Palette, Palette];
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

const LAYER_ROT_RAD = (-5 * Math.PI) / 180;

export function MeshGradientShader({
  speed,
  frequency,
  amplitude,
  cycleSpeed,
  cycleEase,
  palettes,
  colorSpace,
  hueInterpolation,
}: MeshGradientShaderProps) {
  const shaderContext = useShaderContext();

  const [paletteA, paletteB] = palettes;

  const cyclePhaseUniform = useAnimatableSpeed(cycleSpeed);
  const cycleEaseUniform = useAnimatableUniform<number>(cycleEase);

  const paletteAColor0 = useColorUniform(paletteA[0]);
  const paletteAColor1 = useColorUniform(paletteA[1]);
  const paletteAColor2 = useColorUniform(paletteA[2]);
  const paletteAColor3 = useColorUniform(paletteA[3]);
  const paletteBColor0 = useColorUniform(paletteB[0]);
  const paletteBColor1 = useColorUniform(paletteB[1]);
  const paletteBColor2 = useColorUniform(paletteB[2]);
  const paletteBColor3 = useColorUniform(paletteB[3]);

  const phaseUniform = useAnimatableSpeed(speed);
  const frequencyUniform = useAnimatableUniform<number>(frequency);
  const amplitudeUniform = useAnimatableUniform<number>(amplitude);

  useStaticSceneHint(false);

  const aspectNode = useAspectUniform();

  useEffect(() => {
    if (!shaderContext) return;

    const centeredUv = uv().sub(vec2(0.5, 0.5));

    const slowTime = elapsedTime.mul(0.05);
    const noiseInput = vec2(slowTime, centeredUv.x.mul(centeredUv.y));
    const degree01 = simplexNoise(noiseInput).mul(0.5).add(0.5);
    const TWO_TURNS_RAD = Math.PI * 4;
    const ROT_BIAS_RAD = Math.PI;
    const angle = degree01.sub(0.5).mul(TWO_TURNS_RAD).add(ROT_BIAS_RAD);

    const aspect = aspectNode;
    const aspectCorrectedY = centeredUv.y.div(aspect);
    const cosineValue = cos(angle);
    const sineValue = sin(angle);
    const rotatedX = centeredUv.x.mul(cosineValue).sub(aspectCorrectedY.mul(sineValue));
    const rotatedYUnit = centeredUv.x.mul(sineValue).add(aspectCorrectedY.mul(cosineValue));
    const rotatedY = rotatedYUnit.mul(aspect);
    const rotatedUv = vec2(rotatedX, rotatedY);

    const warpX = sin(rotatedUv.y.mul(frequencyUniform).add(phaseUniform)).div(amplitudeUniform);
    const warpY = sin(rotatedUv.x.mul(frequencyUniform).mul(1.5).add(phaseUniform))
      .div(amplitudeUniform)
      .mul(2);
    const warpedUv = vec2(rotatedUv.x.add(warpX), rotatedUv.y.add(warpY));

    const cycle = sin(cyclePhaseUniform);
    const eased = sign(cycle)
      .mul(pow(abs(cycle), cycleEaseUniform))
      .add(1)
      .mul(0.5);

    const color0 = mixColor(paletteAColor0, paletteBColor0, eased, colorSpace, hueInterpolation);
    const color1 = mixColor(paletteAColor1, paletteBColor1, eased, colorSpace, hueInterpolation);
    const color2 = mixColor(paletteAColor2, paletteBColor2, eased, colorSpace, hueInterpolation);
    const color3 = mixColor(paletteAColor3, paletteBColor3, eased, colorSpace, hueInterpolation);

    const layerCosine = Math.cos(LAYER_ROT_RAD);
    const layerSine = Math.sin(LAYER_ROT_RAD);
    const layerX = warpedUv.x.mul(layerCosine).sub(warpedUv.y.mul(layerSine));

    const horizontalMix = smoothstep(-0.3, 0.2, layerX);
    const layer1 = color2.mul(horizontalMix.oneMinus()).add(color1.mul(horizontalMix));
    const layer2 = color3.mul(horizontalMix.oneMinus()).add(color0.mul(horizontalMix));

    const verticalMix = smoothstep(0.5, -0.3, warpedUv.y);
    const color = layer1.mul(verticalMix.oneMinus()).add(layer2.mul(verticalMix));

    const material = new MeshBasicNodeMaterial();

    material.colorNode = vec4(color, 1);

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
  }, [
    shaderContext,
    aspectNode,
    phaseUniform,
    frequencyUniform,
    amplitudeUniform,
    cyclePhaseUniform,
    cycleEaseUniform,
    paletteAColor0,
    paletteAColor1,
    paletteAColor2,
    paletteAColor3,
    paletteBColor0,
    paletteBColor1,
    paletteBColor2,
    paletteBColor3,
    colorSpace,
    hueInterpolation,
  ]);

  return null;
}
