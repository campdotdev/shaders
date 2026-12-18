import {
  Break,
  clamp,
  dot,
  float,
  Fn,
  If,
  int,
  length,
  Loop,
  max,
  mix,
  oneMinus,
  smoothstep,
  uniform,
  uniformArray,
  uv,
  vec2,
  vec4,
} from 'three/tsl';
import type { ShaderNodeObject } from 'three/tsl';
import {
  HalfFloatType,
  LinearFilter,
  type Node,
  RedFormat,
  type Texture,
  Vector4,
  type WebGPURenderer,
} from 'three/webgpu';

import { createTexturePass, type TSLNode } from '../../engine.js';
import { MAX_POINTS } from './path.js';

interface LoopVars {
  index: ShaderNodeObject<Node>;
}

export interface TrailField {
  draw: (points: Float32Array, count: number) => boolean;
  readonly texture: Texture | null;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const FIELD_SCALE = 0.5;
const MAX_FIELD_EDGE = 1024;

function brushFalloff(distance: TSLNode, radius: TSLNode): ShaderNodeObject<Node> {
  return oneMinus(smoothstep(0, max(radius, 1e-5), distance));
}

function nearestOnSegment(
  point: ShaderNodeObject<Node>,
  start: ShaderNodeObject<Node>,
  end: ShaderNodeObject<Node>,
): { along: ShaderNodeObject<Node>; distance: ShaderNodeObject<Node> } {
  const segment = end.sub(start);
  const along = clamp(dot(point.sub(start), segment).div(max(dot(segment, segment), 1e-8)), 0, 1);

  return { along, distance: length(point.sub(start.add(segment.mul(along)))) };
}

export function createTrailField(
  renderer: WebGPURenderer,
  width: number,
  height: number,
): TrailField {
  const vectors = Array.from({ length: MAX_POINTS }, () => new Vector4());
  const points = uniformArray(vectors, 'vec4');
  const count = uniform(0);
  const aspect = uniform(width / height);

  const node = Fn(() => {
    const stretch = vec2(aspect, 1).toVar();
    const texel = stretch.mul(uv()).toVar();
    const heat = float(0).toVar();

    Loop(
      { start: int(1), end: int(MAX_POINTS), name: 'index', condition: '<' },
      ({ index }: LoopVars) => {
        If(float(index).greaterThanEqual(count), () => {
          Break();
        });
        const start = points.element(index.sub(1));
        const end = points.element(index);
        const { along, distance } = nearestOnSegment(
          texel,
          stretch.mul(start.xy),
          stretch.mul(end.xy),
        );
        const brush = brushFalloff(distance, mix(start.z, end.z, along));

        heat.assign(max(heat, brush.mul(mix(start.w, end.w, along))));
      },
    );

    return vec4(heat, 0, 0, 1);
  })();
  const size = (nextWidth: number, nextHeight: number) => {
    const scale = Math.min(FIELD_SCALE, MAX_FIELD_EDGE / Math.max(nextWidth, nextHeight));

    return {
      width: Math.max(1, Math.round(nextWidth * scale)),
      height: Math.max(1, Math.round(nextHeight * scale)),
    };
  };
  const pass = createTexturePass(renderer, node, {
    ...size(width, height),
    type: HalfFloatType,
    filter: LinearFilter,
    format: RedFormat,
  });
  const drawn = new Float32Array(MAX_POINTS * 4);
  let drawnCount = -1;

  return {
    draw(packed, nextCount) {
      if (!pass.texture) return false;
      const used = nextCount * 4;
      let same = nextCount === drawnCount;

      for (let at = 0; same && at < used; at += 1) same = packed[at] === drawn[at];
      if (same) return false;
      for (let at = 0; at < nextCount; at += 1) vectors[at]?.fromArray(packed, at * 4);
      drawn.set(packed.subarray(0, used));
      drawnCount = nextCount;
      count.value = nextCount;
      pass.render();

      return true;
    },
    get texture() {
      return pass.texture;
    },
    resize(nextWidth, nextHeight) {
      if (nextWidth <= 0 || nextHeight <= 0) return;
      const nextSize = size(nextWidth, nextHeight);

      pass.resize(nextSize.width, nextSize.height);
      aspect.value = nextWidth / nextHeight;
      drawnCount = -1;
    },
    dispose() {
      pass.dispose();
    },
  };
}
