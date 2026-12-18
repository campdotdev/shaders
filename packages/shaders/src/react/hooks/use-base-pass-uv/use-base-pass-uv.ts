'use client';

import type { DependencyList } from 'react';

import type { UvTransform } from '../../context/shader-context.js';
import { useResample } from '../use-resample/use-resample.js';

export function useBasePassUv(transform: UvTransform, deps: DependencyList): void {
  useResample((sampleBeneath) => (coordinate) => sampleBeneath(transform(coordinate)), deps);
}
