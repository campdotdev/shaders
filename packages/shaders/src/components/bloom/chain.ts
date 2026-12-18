import type { ShaderNodeObject } from 'three/tsl';
import { clamp, float, passTexture, texture, uniform, uv, vec2, vec4 } from 'three/tsl';
import {
  HalfFloatType,
  LinearFilter,
  Node,
  NodeUpdateType,
  type PassNode,
  RenderTarget,
  type Texture,
  Vector2,
  type WebGPURenderer,
} from 'three/webgpu';

import { createTexturePass, type TexturePass } from '../../engine.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';
import type { ResizeValue } from '../../react/hooks/use-resize/use-resize.js';

type TSLValue = ShaderNodeObject<Node>;
type TexelUniform = ReturnType<typeof uniform<Vector2>>;

const COARSEST_HEIGHT = 8;

const MAX_LEVELS = 8;

const FINEST_SCALE = 8;
const COARSEST_SCALE = Math.log2(COARSEST_HEIGHT) + 1;

export function firstLevelScale(heightPx: number): number {
  return Math.log2(Math.max(heightPx, 1)) - 1;
}

export function levelCount(heightPx: number): number {
  const halvings = Math.floor(Math.log2(Math.max(heightPx, 1) / COARSEST_HEIGHT));

  return Math.min(MAX_LEVELS, Math.max(2, halvings));
}

export function levelSize(widthPx: number, heightPx: number, index: number): [number, number] {
  const divisor = 2 ** (index + 1);

  return [Math.max(1, Math.round(widthPx / divisor)), Math.max(1, Math.round(heightPx / divisor))];
}

const readAt = (map: Texture, texel: TexelUniform, offsetX: number, offsetY: number): TSLValue =>
  vec4(texture(map, uv().add(vec2(offsetX, offsetY).mul(texel))));

const shrink = (map: Texture, texel: TexelUniform): TSLValue => {
  const taps = [
    [-2, 1],
    [0, 2],
    [2, 1],
  ] as const;
  let sum: TSLValue = vec4(0);

  for (const [x, wx] of taps) {
    for (const [y, wy] of taps) {
      sum = sum.add(readAt(map, texel, x, y).mul(wx * wy));
    }
  }

  return sum.mul(1 / 16);
};

const tent = (map: Texture, texel: TexelUniform): TSLValue => {
  const corners = readAt(map, texel, -1, -1)
    .add(readAt(map, texel, 1, -1))
    .add(readAt(map, texel, -1, 1))
    .add(readAt(map, texel, 1, 1));
  const edges = readAt(map, texel, 0, -1)
    .add(readAt(map, texel, -1, 0))
    .add(readAt(map, texel, 1, 0))
    .add(readAt(map, texel, 0, 1));
  const center = readAt(map, texel, 0, 0);

  return corners.add(edges.mul(2)).add(center.mul(4)).div(16);
};

class ChainDrawNode extends Node {
  private readonly draw: () => void;

  constructor(draw: () => void) {
    super('void');
    this.draw = draw;
    this.updateBeforeType = NodeUpdateType.FRAME;
  }

  override updateBefore(): void {
    this.draw();
  }
}

interface Level {
  down: TexturePass;
  shrunk: Texture;
  up: TexturePass | null;
  texel: Vector2;
}

interface Levels {
  bright: TexturePass;
  levels: Level[];
  glow: Texture;
}

function fitTexel(texel: Vector2, pass: TexturePass): void {
  texel.set(1 / pass.width, 1 / pass.height);
}

const transparent = vec4(0, 0, 0, 0);

function buildLevels(
  renderer: WebGPURenderer,
  source: TSLValue,
  radius: TSLValue,
  firstScale: TSLValue,
  brightTexel: TexelUniform,
  widthPx: number,
  heightPx: number,
): Levels | null {
  const count = levelCount(heightPx);
  const levels: Level[] = [];
  const passes: TexturePass[] = [];

  const createPass = (node: TSLValue, [width, height]: [number, number]): TexturePass => {
    const pass = createTexturePass(renderer, node, {
      width,
      height,
      type: HalfFloatType,
      filter: LinearFilter,
    });

    passes.push(pass);

    return pass;
  };

  const fail = () => {
    for (const pass of passes) pass.dispose();

    return null;
  };

  const bright = createPass(source, [widthPx, heightPx]);

  if (!bright.texture) return fail();
  fitTexel(brightTexel.value, bright);
  const first = shrink(bright.texture, brightTexel);

  for (let index = 0; index < count; index += 1) {
    const above = levels.at(-1);
    const down = createPass(
      above ? shrink(above.shrunk, uniform(above.texel)) : first,
      levelSize(widthPx, heightPx, index),
    );
    const shrunk = down.texture;

    if (shrunk === null) return fail();
    const texel = new Vector2();

    fitTexel(texel, down);
    levels.push({ down, shrunk, up: null, texel });
  }

  const coarseEnd = clamp(radius, 0, 1)
    .mul(COARSEST_SCALE - FINEST_SCALE)
    .add(FINEST_SCALE);
  const fineEnd = float(FINEST_SCALE + 1);
  const weightAt = (index: number): TSLValue => {
    const scale = firstScale.sub(index);

    if (index === 0) return clamp(fineEnd.sub(scale), 0, fineEnd.sub(coarseEnd));
    const fadeIn = clamp(scale.sub(coarseEnd).add(1), 0, 1);
    const fadeOut = clamp(fineEnd.sub(scale), 0, 1);

    return fadeIn.mul(fadeOut);
  };
  let below: { image: Texture; texel: Vector2; weight: TSLValue } | null = null;

  for (const [index, level] of [...levels.entries()].reverse()) {
    if (below === null) {
      below = { image: level.shrunk, texel: level.texel, weight: weightAt(index) };
      continue;
    }
    const texel = uniform(level.texel);
    const local = readAt(level.shrunk, texel, -0.5, -0.5)
      .add(readAt(level.shrunk, texel, 0.5, -0.5))
      .add(readAt(level.shrunk, texel, -0.5, 0.5))
      .add(readAt(level.shrunk, texel, 0.5, 0.5))
      .mul(0.25);
    const own = local.mul(weightAt(index));
    const up = createPass(
      own.add(tent(below.image, uniform(below.texel)).mul(below.weight)),
      levelSize(widthPx, heightPx, index),
    );
    const summed = up.texture;

    if (summed === null) return fail();
    level.up = up;
    below = { image: summed, texel: level.texel, weight: float(1) };
  }

  return below ? { levels, bright, glow: below.image } : fail();
}

export interface BloomChain {
  setSource: (source: TSLValue) => void;
  brightTexel: TexelUniform;
  glowAt: (coordinate: TSLValue) => TSLValue;
  start: (shaderContext: ShaderContextValue) => () => void;
}

export function createBloomChain(radius: TSLValue, isOn: () => boolean = () => true): BloomChain {
  let built: Levels | null = null;
  let source: TSLValue = transparent;
  let fitToCanvas: (() => void) | null = null;

  const draw = () => {
    fitToCanvas?.();
    if (!built || !isOn()) return;
    built.bright.render();
    for (const level of built.levels) level.down.render();
    for (const level of [...built.levels].reverse()) level.up?.render();
  };

  const drawNode = new ChainDrawNode(draw);
  const standIn = new RenderTarget(1, 1).texture;
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const glowTexture = passTexture(drawNode as unknown as PassNode, standIn);

  const ready = uniform(0);

  const brightTexel = uniform(new Vector2(1, 1));

  const firstScale = uniform(0);

  return {
    setSource(nextSource) {
      source = nextSource;
      built?.bright.setNode(nextSource);
    },

    brightTexel,

    glowAt: (coordinate) => glowTexture.uv(coordinate).mul(ready),

    start(shaderContext) {
      const renderer = shaderContext.renderer.three;

      standIn.needsUpdate = true;

      const release = () => {
        if (!built) return;
        built.bright.dispose();
        for (const level of built.levels) {
          level.down.dispose();
          level.up?.dispose();
        }
        built = null;
        glowTexture.value = standIn;
        ready.value = 0;
      };

      const fit = ([width, height]: ResizeValue) => {
        const pixelRatio = renderer.getPixelRatio();
        const widthPx = Math.max(1, Math.round(width * pixelRatio));
        const heightPx = Math.max(1, Math.round(height * pixelRatio));

        firstScale.value = firstLevelScale(heightPx);

        if (built?.levels.length === levelCount(heightPx)) {
          built.bright.resize(widthPx, heightPx);
          fitTexel(brightTexel.value, built.bright);
          for (const [index, level] of built.levels.entries()) {
            const [levelWidth, levelHeight] = levelSize(widthPx, heightPx, index);

            level.down.resize(levelWidth, levelHeight);
            level.up?.resize(levelWidth, levelHeight);
            fitTexel(level.texel, level.down);
          }
        } else {
          release();
          built = buildLevels(
            renderer,
            source,
            radius,
            float(firstScale),
            brightTexel,
            widthPx,
            heightPx,
          );
          if (built) {
            glowTexture.value = built.glow;
            ready.value = 1;
          }
        }
      };

      fit(shaderContext.canvasSize.get());
      shaderContext.scheduler.requestRender();

      let resizedTo: ResizeValue | null = null;

      fitToCanvas = () => {
        if (!resizedTo) return;
        fit(resizedTo);
        resizedTo = null;
      };
      const stopFitting = shaderContext.canvasSize.on('change', (size) => {
        resizedTo = size;
        shaderContext.scheduler.requestRender();
      });

      return () => {
        fitToCanvas = null;
        stopFitting();
        release();
        standIn.dispose();
      };
    },
  };
}
