import { useMemo } from 'react';

import { useAnimatableUniform } from '@camp-dev/shaders';

import { edgeGlow } from '../../../../../../packages/shaders/src/primitives/edge-glow/edge-glow';
import { glowDefaults } from './settings';

export function useEdgeGlow(settings?: typeof glowDefaults) {
  const values = settings ?? glowDefaults;
  const width = useAnimatableUniform(values.width);
  const softness = useAnimatableUniform(values.softness);
  const intensity = useAnimatableUniform(values.intensity);
  const rim = useMemo(() => edgeGlow({ width, softness, intensity }), [width, softness, intensity]);

  return settings && rim;
}
