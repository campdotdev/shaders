'use client';

import { useEffect, useMemo } from 'react';

import { uniform } from 'three/tsl';
import { Vector3 } from 'three/webgpu';

import { parseColorString } from '../../../engine.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

export function useColorUniform(color: string): ReturnType<typeof uniform<Vector3>> {
  const shaderContext = useShaderContext();

  const colorUniform = useMemo(
    () => uniform(new Vector3(...parseColorString(color))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    colorUniform.value.set(...parseColorString(color));
    shaderContext?.scheduler.requestRender();
  }, [color, colorUniform, shaderContext]);

  return colorUniform;
}
