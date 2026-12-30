import { useEffect } from 'react';

import { useShaderContext } from '@camp-dev/shaders';
import { Fn, uv } from 'three/tsl';

import { addPlaneMesh } from '@/lib/meshUtils';

import {
  drawLines,
  type LineStack,
} from '../../../../../../packages/shaders/src/primitives/lines/lines';

export function Lines({ path, layers, front, opacity, feather, edge }: LineStack) {
  const context = useShaderContext();

  useEffect(() => {
    if (!context) return;

    const color = Fn(() => drawLines(uv(), { path, layers, front, opacity, feather, edge }))();
    const remove = addPlaneMesh(context, color, 'premultiplied');

    context.scheduler.requestRender();

    return () => {
      remove();
      context.scheduler.requestRender();
    };
  }, [context, path, layers, front, opacity, feather, edge]);

  return null;
}
