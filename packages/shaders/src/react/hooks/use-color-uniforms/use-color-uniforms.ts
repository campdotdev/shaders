'use client';

import { useEffect, useMemo, useRef } from 'react';

import { uniform } from 'three/tsl';
import { Vector3 } from 'three/webgpu';

import { parseColorString } from '../../../engine.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

type ColorUniform = ReturnType<typeof uniform<Vector3>>;

export interface ColorRevision {
  readonly current: number;
}

export interface ColorUniforms {
  colorUniforms: () => ColorUniform[];
  revision: ColorRevision;
}

export function useColorUniforms(colors: string[]): ColorUniforms {
  const shaderContext = useShaderContext();
  const pool = useMemo<ColorUniform[]>(() => [], []);
  const revision = useRef(0);
  const colorsKey = colors.join('|');

  const colorUniforms = () =>
    colors.map(
      (color, index) => (pool[index] ??= uniform(new Vector3(...parseColorString(color)))),
    );

  useEffect(() => {
    const uniforms = colorUniforms();

    colors.forEach((color, index) => uniforms[index]?.value.set(...parseColorString(color)));

    revision.current += 1;
    shaderContext?.scheduler.requestRender();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colorsKey, pool, shaderContext]);

  return { colorUniforms, revision };
}
