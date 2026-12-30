import { useEffect } from 'react';

import { useShaderContext } from '@camp-dev/shaders';
import { Fn, uv, vec4 } from 'three/tsl';

import { addPlaneMesh } from '@/lib/meshUtils';

import type { Sampler } from '../../../../../packages/shaders/src/primitives/pattern/pattern';

export function Fill({ color }: { color: Sampler }) {
  const context = useShaderContext();

  useEffect(() => {
    if (!context) return;

    const remove = addPlaneMesh(context, Fn(() => vec4(color(uv()), 1))());

    context.scheduler.requestRender();

    return () => {
      remove();
      context.scheduler.requestRender();
    };
  }, [color, context]);

  return null;
}
