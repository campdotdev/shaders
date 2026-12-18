import type { ShaderNodeObject } from 'three/tsl';
import { float, floor, Fn, fract, mix, texture, type uniform, uv, vec2, vec4 } from 'three/tsl';
import { HalfFloatType, LinearFilter, type Node, RedFormat } from 'three/webgpu';

import { createTexturePass, stableHash, stableHashUint, type TSLNode } from '../../engine.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';
import { FLOW_PERIOD, wrapIndex } from './flow.js';

const PAINT_PERIOD = FLOW_PERIOD;

const LAYER_FREQUENCIES = [1, 2, 4, 8, 16];

const PAINT_TEXELS = 1024;

const LAYER_GAIN = 0.6;

const INLINE_LAYERS = 2;

function valueNoise(
  point: ShaderNodeObject<Node>,
  seedWord: ShaderNodeObject<Node>,
  period: number,
) {
  const cell = floor(point);
  const local = fract(point);

  const fade = local
    .mul(local)
    .mul(local)
    .mul(local.mul(local.mul(6).sub(15)).add(10));

  const lowerRow = stableHashUint(wrapIndex(cell.y, period).toUint().add(seedWord));
  const upperRow = stableHashUint(wrapIndex(cell.y.add(1), period).toUint().add(seedWord));
  const leftColumn = wrapIndex(cell.x, period).toUint();
  const rightColumn = wrapIndex(cell.x.add(1), period).toUint();
  const heightAt = (column: ShaderNodeObject<Node>, rowWord: ShaderNodeObject<Node>) =>
    stableHash(column.add(rowWord)).mul(2).sub(1);

  const lower = mix(heightAt(leftColumn, lowerRow), heightAt(rightColumn, lowerRow), fade.x);
  const upper = mix(heightAt(leftColumn, upperRow), heightAt(rightColumn, upperRow), fade.x);

  return mix(lower, upper, fade.y);
}

interface PaintInputs {
  seed: TSLNode;
}

function paintNoise(point: TSLNode, { seed }: PaintInputs, layerCount: number) {
  const seedWord = stableHashUint(stableHashUint(float(seed)).add(1));
  let total = float(0);
  let totalWeight = 0;
  let weight = 1;

  LAYER_FREQUENCIES.slice(0, layerCount).forEach((frequency, layer) => {
    const layerNoise = valueNoise(
      vec2(point).mul(frequency),
      seedWord.add(layer),
      PAINT_PERIOD * frequency,
    );

    total = total.add(layerNoise.mul(weight));
    totalWeight += weight;
    weight *= LAYER_GAIN;
  });

  return total.div(totalWeight);
}

export type PaintAt = (point: ShaderNodeObject<Node>) => ShaderNodeObject<Node>;

export interface PaintPass {
  paintAt: PaintAt;
  dispose: () => void;
}

export function createPaintPass(
  shaderContext: ShaderContextValue,
  inputs: { seed: ReturnType<typeof uniform<number>> },
): PaintPass {
  const side = PAINT_TEXELS + 1;

  const paintNode = Fn(() => {
    const point = uv()
      .mul(side)
      .sub(0.5)
      .mul(PAINT_PERIOD / PAINT_TEXELS);

    return vec4(paintNoise(point, inputs, LAYER_FREQUENCIES.length), 0, 0, 1);
  })();

  const pass = createTexturePass(shaderContext.renderer.three, paintNode, {
    width: side,
    height: side,
    type: HalfFloatType,
    filter: LinearFilter,
    format: RedFormat,
  });
  const paintTexture = pass.texture;

  if (paintTexture === null) {
    return {
      paintAt: (point) => paintNoise(point, inputs, INLINE_LAYERS),
      dispose: () => undefined,
    };
  }

  let drawnSeed = Number.NaN;
  const removePrePass = shaderContext.registerPrePass(() => {
    if (inputs.seed.value === drawnSeed) return;
    drawnSeed = inputs.seed.value;
    pass.render();
  });

  return {
    paintAt: (point) => {
      const periodFraction = fract(point.mul(1 / PAINT_PERIOD));
      const coordinate = periodFraction.mul(PAINT_TEXELS).add(0.5).div(side);

      return texture(paintTexture, coordinate).r;
    },
    dispose() {
      removePrePass();
      pass.dispose();
    },
  };
}
