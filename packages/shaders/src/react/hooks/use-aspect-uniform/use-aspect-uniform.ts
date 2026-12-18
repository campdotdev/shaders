'use client';

import { useEffect, useMemo } from 'react';

import { uniform } from 'three/tsl';

import { type ResizeValue, useResize } from '../use-resize/use-resize.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

const FALLBACK_ASPECT = 16 / 9;

export function useAspectUniform(): ReturnType<typeof uniform<number>> {
  const shaderContext = useShaderContext();
  const resize = useResize();

  const [initialWidth, initialHeight] = resize.get();
  const aspectUniform = useMemo(
    () => uniform(initialHeight > 0 ? initialWidth / initialHeight : FALLBACK_ASPECT),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const scheduler = shaderContext?.scheduler;
    const write = ([width, height]: ResizeValue) => {
      if (width <= 0 || height <= 0) return;
      aspectUniform.value = width / height;
      scheduler?.requestRender();
    };

    write(resize.get());

    return resize.on('change', write);
  }, [shaderContext, resize, aspectUniform]);

  return aspectUniform;
}
