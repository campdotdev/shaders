import { useEffect } from 'react';

import {
  colorRamp,
  type TSLNode,
  useAnimatableUniform,
  useShaderContext,
  voronoiCells,
} from '@camp-dev/shaders';
import { Fn, mix, screenSize, smoothstep, uv, vec4 } from 'three/tsl';

import { addPlaneMesh } from '@/lib/meshUtils';
import { paletteOklch } from '@/lib/palette';

import { toColorRampStops } from '../../../../../../packages/shaders/src/components/shared/color';
import type { edgeGlow } from '../../../../../../packages/shaders/src/primitives/edge-glow/edge-glow';
import type { cellDefaults } from './settings';

const colors = [paletteOklch.sky[9], paletteOklch.blue[7], paletteOklch.violet[9]];

type CellFieldProps = typeof cellDefaults & {
  edge?: ReturnType<typeof edgeGlow>;
  time: TSLNode;
};

export function CellField({ scale, irregularity, drift, filled, edge, time }: CellFieldProps) {
  const context = useShaderContext();
  const density = useAnimatableUniform(scale);
  const jitter = useAnimatableUniform(irregularity);
  const motion = useAnimatableUniform(drift);
  const fill = useAnimatableUniform(filled ? 1 : 0);

  useEffect(() => {
    if (!context) return;

    const color = Fn(() => {
      const point = uv().sub(0.5).mul(screenSize.div(screenSize.y)).mul(density);
      const cells = voronoiCells(point, { time, jitter, drift: motion });
      const tint = colorRamp(
        mix(uv().x, uv().y, 0.35),
        toColorRampStops(colors.map((stop) => ({ color: stop }))),
        'oklab',
      ).max(0);
      const unitsPerPixel = density.div(screenSize.y);
      const outline = smoothstep(0, unitsPerPixel, cells.edgeDistance).oneMinus();
      const coverage = mix(outline, 0.92, fill);
      const shade = smoothstep(-0.7, 0.7, cells.seedOffset.y);
      const face = cells.hash.mul(0.16).add(0.022).mul(shade);
      const base = mix(0.25, face, fill).mul(coverage);
      const light = edge ? edge(cells.edgeDistance, unitsPerPixel) : 0;

      return vec4(tint.mul(base.add(light)), coverage);
    })();
    const remove = addPlaneMesh(context, color, 'premultiplied');

    context.scheduler.requestRender();

    return () => {
      remove();
      context.scheduler.requestRender();
    };
  }, [context, density, jitter, motion, fill, edge, time]);

  return null;
}
