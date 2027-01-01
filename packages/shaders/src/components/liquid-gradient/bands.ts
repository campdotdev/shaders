import type { ShaderNodeObject } from 'three/tsl';
import {
  clamp,
  float,
  Fn,
  Loop,
  max,
  smoothstep,
  texture,
  type uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { HalfFloatType, LinearFilter, NearestFilter, type Node } from 'three/webgpu';

import {
  colorRamp,
  type ColorRampStop,
  type ColorSpace,
  createTexturePass,
  type HueInterpolation,
  type TSLNode,
} from '../../engine.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';
import type { ColorRevision } from '../../react/hooks/use-color-uniforms/use-color-uniforms.js';

const MIN_BLEND_WIDTH = 1e-4;

const AVERAGE_SAMPLES = 64;

const INLINE_AVERAGE_SAMPLES = 16;

export interface BandPalette {
  stops: ColorRampStop[];
  revision: ColorRevision;
  colorSpace: ColorSpace;
  hueInterpolation: HueInterpolation;
}

function easeStops(
  coordinate: TSLNode,
  stops: ColorRampStop[],
  softness: TSLNode,
  footprint: TSLNode,
): ShaderNodeObject<Node> {
  const first = stops[0];

  if (first === undefined) return float(coordinate);

  let eased = float(first.position);

  for (let i = 1; i < stops.length; i += 1) {
    const start = stops[i - 1]?.position ?? 0;
    const span = (stops[i]?.position ?? 0) - start;

    if (span <= 0) continue;

    const width = clamp(max(softness, float(footprint).div(span)), MIN_BLEND_WIDTH, 1);
    const halfWidth = width.mul(0.5);
    const segmentX = float(coordinate).sub(start).div(span);

    eased = eased.add(
      smoothstep(float(0.5).sub(halfWidth), halfWidth.add(0.5), segmentX).mul(span),
    );
  }

  return eased;
}

function bandColor(
  coordinate: TSLNode,
  { stops, colorSpace, hueInterpolation }: BandPalette,
  softness: TSLNode,
  footprint: TSLNode,
): ShaderNodeObject<Node> {
  return colorRamp(
    easeStops(coordinate, stops, softness, footprint),
    stops,
    colorSpace,
    hueInterpolation,
  );
}

const RAMP_TEXELS = 1024;

export interface RampPass {
  colorAt: (coordinate: TSLNode, softness: TSLNode, footprint: TSLNode) => ShaderNodeObject<Node>;
  dispose: () => void;
}

export function createRampPass(shaderContext: ShaderContextValue, palette: BandPalette): RampPass {
  const inline: RampPass = {
    colorAt: (coordinate, softness, footprint) =>
      bandColor(coordinate, palette, softness, footprint),
    dispose: () => undefined,
  };

  const hasNarrowInterval = palette.stops.some((stop, index) => {
    const previous = palette.stops[index - 1];
    const span = previous === undefined ? 0 : stop.position - previous.position;

    return span > 0 && span < 4 / (RAMP_TEXELS - 1);
  });

  if (palette.stops.length < 2 || palette.colorSpace === 'linear' || hasNarrowInterval)
    return inline;

  const texelCoordinate = uv()
    .x.mul(RAMP_TEXELS)
    .sub(0.5)
    .div(RAMP_TEXELS - 1);
  const pass = createTexturePass(
    shaderContext.renderer.three,
    vec4(
      colorRamp(texelCoordinate, palette.stops, palette.colorSpace, palette.hueInterpolation),
      1,
    ),
    { width: RAMP_TEXELS, height: 1, type: HalfFloatType, filter: LinearFilter },
  );
  const rampTexture = pass.texture;

  if (rampTexture === null) return inline;

  let drawnRevision = Number.NaN;
  const removePrePass = shaderContext.registerPrePass(() => {
    if (palette.revision.current === drawnRevision) return;
    drawnRevision = palette.revision.current;
    pass.render();
  });

  return {
    colorAt: (coordinate, softness, footprint) => {
      const eased = easeStops(coordinate, palette.stops, softness, footprint);
      const sampleX = clamp(eased, 0, 1)
        .mul(RAMP_TEXELS - 1)
        .add(0.5)
        .div(RAMP_TEXELS);

      return texture(rampTexture, vec2(sampleX, 0.5)).rgb;
    },
    dispose() {
      removePrePass();
      pass.dispose();
    },
  };
}

function averageBandColor(palette: BandPalette, softness: TSLNode, sampleCount: number) {
  return Fn(() => {
    const total = vec3(0, 0, 0).toVar();

    Loop(sampleCount, ({ i }: { i: ShaderNodeObject<Node> }) => {
      const coordinate = float(i).add(0.5).div(sampleCount);

      total.addAssign(bandColor(coordinate, palette, softness, float(0)));
    });

    return total.div(sampleCount);
  })();
}

export interface AveragePass {
  color: ShaderNodeObject<Node>;
  dispose: () => void;
}

export function createAveragePass(
  shaderContext: ShaderContextValue,
  palette: BandPalette,
  softness: ReturnType<typeof uniform<number>>,
): AveragePass {
  const pass = createTexturePass(
    shaderContext.renderer.three,
    vec4(averageBandColor(palette, softness, AVERAGE_SAMPLES), 1),
    { width: 1, height: 1, type: HalfFloatType, filter: NearestFilter },
  );
  const averageTexture = pass.texture;

  if (averageTexture === null) {
    return {
      color: averageBandColor(palette, softness, INLINE_AVERAGE_SAMPLES),
      dispose: () => undefined,
    };
  }

  let drawnSoftness = Number.NaN;
  let drawnRevision = Number.NaN;
  const removePrePass = shaderContext.registerPrePass(() => {
    if (softness.value === drawnSoftness && palette.revision.current === drawnRevision) return;
    drawnSoftness = softness.value;
    drawnRevision = palette.revision.current;
    pass.render();
  });

  return {
    color: texture(averageTexture, vec2(0.5, 0.5)).rgb,
    dispose() {
      removePrePass();
      pass.dispose();
    },
  };
}
