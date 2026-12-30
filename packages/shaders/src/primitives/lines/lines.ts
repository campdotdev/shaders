import { float, fwidth, mix, smoothstep, vec3, vec4 } from 'three/tsl';

import type { TSLNode } from '../color-ramp/color-ramp.js';
import type { PatternValue, Position } from '../pattern/pattern.js';

export type LinePath = (x: Position, index: number, count: number) => TSLNode;

interface LineLayer {
  width: PatternValue;
  color: TSLNode;
}

export interface LineStack {
  path: LinePath;
  layers: readonly LineLayer[];
  front?: 'first' | 'last';
  opacity?: PatternValue;
  feather?: PatternValue;
  edge?: (boundary: Position) => TSLNode;
}

export function drawLines(
  position: Position,
  { path, layers, front = 'first', opacity = 1, feather = fwidth(position.y), edge }: LineStack,
) {
  const ordered = [...layers.entries()];

  if (front === 'first') ordered.reverse();

  const fade = float(feather).max(1e-6);
  const alpha = float(opacity).clamp(0, 1);
  let pixel = vec4(0);

  for (const [index, layer] of ordered) {
    const center = path(position.x, index, layers.length);
    const width = float(layer.width).max(0);
    const boundary = position.y.sub(center).abs().sub(width.mul(0.5));
    const visibility = width.div(fade).min(1).mul(alpha);
    const coverage = smoothstep(float(0), fade, boundary).oneMinus().mul(visibility);

    pixel = vec4(mix(pixel, vec4(layer.color, 1), coverage));

    if (edge) {
      const light = float(edge(boundary)).max(0).mul(visibility);
      const glow = vec3(layer.color).max(0).mul(light);

      pixel = vec4(pixel.add(vec4(glow, 0)));
    }
  }

  return pixel;
}
