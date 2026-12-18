'use client';

import type { DependencyList } from 'react';

import type { PostProcessTransform } from '../../context/shader-context.js';
import { useSceneRegistration } from '../use-scene-registration/use-scene-registration.js';

export function usePostProcessPass(transform: PostProcessTransform, deps: DependencyList): void {
  useSceneRegistration(
    (shaderContext, slot) => shaderContext.registerOverlay(transform, slot),
    deps,
  );
}
