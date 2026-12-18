'use client';

import type { DependencyList } from 'react';

import type { Resample } from '../../context/shader-context.js';
import { useSceneRegistration } from '../use-scene-registration/use-scene-registration.js';

export function useResample(resample: Resample, deps: DependencyList): void {
  useSceneRegistration(
    (shaderContext, slot) => shaderContext.registerResample(resample, slot),
    deps,
  );
}
