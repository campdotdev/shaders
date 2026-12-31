'use client';

import { useCallback } from 'react';

import { float, Fn, mix, sin, uv, vec2, vec3 } from 'three/tsl';

import {
  ridges,
  samplePattern,
  type TSLNode,
  useAnimatableUniform,
  useShaderMaterial,
  waves,
} from './candidate';

const ridgeSpeed = 2;

export const sunset = ridges({ scale: 1.25, waviness: 0.65, speed: ridgeSpeed }).palette([
  '#0f0b1b',
  '#170f2b',
  '#4d163a',
  '#a80019',
  '#d76f00',
  '#ffc94c',
]);
const tide = waves({ frequency: 1.15, amplitude: 0.48, speed: 0.5 });
const lens = tide.band(260).remap(0, 1);

export const defaults = { bend: 0.045, flutes: 36, light: 0.65 };

export function useGlassMaterial(phase: TSLNode, settings = defaults, plain = false) {
  const bend = useAnimatableUniform(settings.bend);
  const flutes = useAnimatableUniform(settings.flutes);
  const light = useAnimatableUniform(settings.light);

  const build = useCallback(
    () =>
      Fn(() => {
        const point = uv();

        if (plain) return samplePattern(sunset, { position: point, phase });

        const tidePhase = float(phase).mul(lens.wave.speed / ridgeSpeed);
        const strength = samplePattern(lens, { position: point, phase: tidePhase }).toVar();
        const angle = point.x
          .mul(flutes)
          .mul(Math.PI * 2)
          .add(strength.mul(3));
        const slope = sin(angle).toVar();
        const offset = vec2(slope.mul(0.45), slope.mul(0.75).add(1)).mul(bend).mul(strength);
        const color = samplePattern(sunset, { position: point.add(offset), phase });
        const glint = slope.max(0).pow(12).mul(strength).mul(light);

        return mix(color, vec3(1, 0.78, 0.48), glint);
      })(),
    [bend, flutes, light, phase, plain],
  );

  return useShaderMaterial(build);
}
