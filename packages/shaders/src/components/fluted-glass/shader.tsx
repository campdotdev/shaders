'use client';

import { useEffect, useMemo } from 'react';

import type { ShaderNodeObject } from 'three/tsl';
import {
  abs,
  cos,
  dot,
  fract,
  max,
  normalize,
  pow,
  screenSize,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { Node } from 'three/webgpu';

import { fluteSurface } from '../../engine.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useColorUniform } from '../../react/hooks/use-color-uniform/use-color-uniform.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';
import { useResample } from '../../react/hooks/use-resample/use-resample.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';

export interface FlutedGlassShaderProps {
  fluteWidth: AnimatableProp<number>;
  angle: AnimatableProp<number>;
  refraction: AnimatableProp<number>;
  dispersion: AnimatableProp<number>;
  crossSection: AnimatableProp<number>;
  lightAngle: AnimatableProp<number>;
  highlight: AnimatableProp<number>;
  highlightColor: string;
  shadow: AnimatableProp<number>;
}

const LIGHT_HEIGHT = 30;
const LIGHT_HEIGHT_RADIANS = (LIGHT_HEIGHT * Math.PI) / 180;
const HIGHLIGHT_SHARPNESS = 32;
const SHADOW_WIDTH = 0.5;

const MIN_ALPHA = 0.001;

function flipY(vector: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  return vector.mul(vec2(1, -1));
}

function mirrorOntoCanvas(coordinate: ShaderNodeObject<Node>): ShaderNodeObject<Node> {
  return abs(fract(coordinate.div(2)).mul(2).sub(1)).oneMinus();
}

export function FlutedGlassShader({
  fluteWidth,
  angle,
  refraction,
  dispersion,
  crossSection,
  lightAngle,
  highlight,
  highlightColor,
  shadow,
}: FlutedGlassShaderProps) {
  const shaderContext = useShaderContext();

  const fluteWidthUniform = useAnimatableUniform(fluteWidth);
  const angleUniform = useAnimatableUniform(angle);
  const refractionUniform = useAnimatableUniform(refraction);
  const dispersionUniform = useAnimatableUniform(dispersion);
  const crossSectionUniform = useAnimatableUniform(crossSection);
  const lightAngleUniform = useAnimatableUniform(lightAngle);
  const highlightUniform = useAnimatableUniform(highlight);
  const shadowUniform = useAnimatableUniform(shadow);

  const highlightColorUniform = useColorUniform(highlightColor);

  const resize = useResize();
  const pixelRatioUniform = useMemo(
    () => uniform(resize.get()[2] || 1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const apply = () => {
      const rendererRatio = shaderContext?.renderer.three.getPixelRatio();

      pixelRatioUniform.value =
        rendererRatio !== undefined && rendererRatio > 0 ? rendererRatio : resize.get()[2] || 1;
      shaderContext?.scheduler.requestRender();
    };

    apply();

    return resize.on('change', apply);
  }, [resize, pixelRatioUniform, shaderContext]);

  const surfaceAt = (coordinate: ShaderNodeObject<Node>) =>
    fluteSurface(flipY(coordinate.sub(0.5).mul(screenSize)), {
      fluteWidth: fluteWidthUniform.mul(pixelRatioUniform),
      angle: angleUniform,
      refraction: refractionUniform,
      crossSection: crossSectionUniform,
    });

  useResample(
    (sampleBeneath) => (coordinate) => {
      const { bend } = surfaceAt(coordinate);

      const offset = flipY(bend).div(screenSize);
      const bent = coordinate.add(offset);

      const split = offset.mul(dispersionUniform);

      const red = sampleBeneath(mirrorOntoCanvas(bent.sub(split)));
      const green = sampleBeneath(mirrorOntoCanvas(bent));
      const blue = sampleBeneath(mirrorOntoCanvas(bent.add(split)));

      const redColor = red.r.div(max(red.a, MIN_ALPHA)).mul(green.a);
      const blueColor = blue.b.div(max(blue.a, MIN_ALPHA)).mul(green.a);

      return vec4(redColor, green.g, blueColor, green.a);
    },
    [
      fluteWidthUniform,
      angleUniform,
      refractionUniform,
      dispersionUniform,
      crossSectionUniform,
      pixelRatioUniform,
    ],
  );

  usePostProcessPass(
    (input) => {
      const { slope, fromCenter, steepness } = surfaceAt(uv());

      const shade = smoothstep(1 - SHADOW_WIDTH, 1, fromCenter)
        .mul(steepness)
        .mul(shadowUniform);
      const shaded = input.rgb.mul(shade.oneMinus());

      const normal = normalize(vec3(slope, 1));

      const lightRadians = lightAngleUniform.mul(Math.PI / 180);
      const toLight = vec3(
        cos(lightRadians).mul(Math.cos(LIGHT_HEIGHT_RADIANS)),
        sin(lightRadians).mul(Math.cos(LIGHT_HEIGHT_RADIANS)),
        Math.sin(LIGHT_HEIGHT_RADIANS),
      );

      const halfway = normalize(toLight.add(vec3(0, 0, 1)));
      const specular = pow(max(dot(normal, halfway), 0), HIGHLIGHT_SHARPNESS);

      const light = specular.mul(highlightUniform).mul(input.a).mul(highlightColorUniform);

      return vec4(shaded.add(light), input.a);
    },
    [
      fluteWidthUniform,
      angleUniform,
      refractionUniform,
      crossSectionUniform,
      pixelRatioUniform,
      lightAngleUniform,
      highlightUniform,
      highlightColorUniform,
      shadowUniform,
    ],
  );

  return null;
}
