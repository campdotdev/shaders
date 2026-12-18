'use client';

import { type DependencyList, useEffect, useState } from 'react';

import type { ShaderContextValue, Slot } from '../../context/shader-context.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';

export function useSceneRegistration(
  register: (shaderContext: ShaderContextValue, slot: Slot) => () => void,
  deps: DependencyList,
): void {
  const shaderContext = useShaderContext();
  const [slot] = useState<Slot>(() => ({}));

  useEffect(() => {
    if (!shaderContext) return;

    const { scheduler } = shaderContext;
    const unregister = register(shaderContext, slot);

    scheduler.requestRender();

    return () => {
      unregister();
      scheduler.requestRender();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shaderContext, slot, ...deps]);
}
