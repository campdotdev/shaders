'use client';

import { useEffect, useMemo } from 'react';

import type { ShaderNodeObject } from 'three/tsl';
import {
  abs,
  exp,
  float,
  length,
  log2,
  max,
  modInt,
  round,
  select,
  sin,
  smoothstep,
  step,
  texture,
  uint,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { Node, TextureNode } from 'three/webgpu';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector2 } from 'three/webgpu';

import {
  displace,
  signedDistanceFieldCircle,
  signedDistanceFieldCross,
  stableHashUint,
  type TSLNode,
} from '../../engine.js';
import {
  decodeMarkAtlas,
  describeMarkup,
  getMarkAtlasPlaceholder,
  warnMarkOnce,
} from '../../primitives/mark-atlas/atlas.js';
import {
  MARK_TILE_MAX_MIP_LEVEL,
  MARK_TILE_PADDING,
  MARK_TILE_SIZE,
  type MarkTile,
  type MarkTilePlan,
  planMarkTiles,
} from '../../primitives/mark-atlas/plan.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useColorUniform } from '../../react/hooks/use-color-uniform/use-color-uniform.js';
import { type ResizeValue, useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { type DotShape, resolveMarkEntries } from './marks.js';

export type { DotShape } from './marks.js';

type SampleAtPosition = (position: ShaderNodeObject<Node>) => TSLNode;

export interface DotFieldShaderProps {
  shape: DotShape | readonly DotShape[];
  spacing: AnimatableProp<number>;
  dotSize: AnimatableProp<number> | SampleAtPosition;
  color: string | SampleAtPosition;
  speed: AnimatableProp<number>;
  amplitude: AnimatableProp<number>;
  wavelength: AnimatableProp<number>;
  decay: AnimatableProp<number>;
  center: PositionProp;
}

const UNUSED_COLOR = '#000000';

const CROSS_ARM_THICKNESS = 0.317;

const RIM_SOFTNESS_PX = 0.7;

const HASH_DOMAIN_OFFSET = 2 ** 20;

interface DotFieldMaterialInputs {
  entries: readonly DotShape[];
  plan: MarkTilePlan;
  atlasNode: ShaderNodeObject<TextureNode>;
  spacingUniform: TSLNode;
  dprUniform: TSLNode;
  dotSize: TSLNode | SampleAtPosition;
  phaseUniform: TSLNode;
  amplitudeUniform: TSLNode;
  wavelengthUniform: TSLNode;
  decayUniform: TSLNode;
  centerUniform: TSLNode;
  resUniform: TSLNode;
  color: TSLNode | SampleAtPosition;
}

function buildDotFieldMaterial({
  entries,
  plan,
  atlasNode,
  spacingUniform,
  dprUniform,
  dotSize,
  phaseUniform,
  amplitudeUniform,
  wavelengthUniform,
  decayUniform,
  centerUniform,
  resUniform,
  color,
}: DotFieldMaterialInputs): MeshBasicNodeMaterial {
  const cellCoord = uv().sub(0.5).mul(resUniform).div(spacingUniform);
  const cellIndex = round(cellCoord);
  const cellLocal = cellCoord.sub(cellIndex);

  const originIndex = round(
    vec2(0, 0).add(centerUniform).sub(0.5).mul(resUniform).div(spacingUniform),
  );

  const toCell = cellIndex.sub(originIndex);
  const distCells = length(toCell);
  const dirFromCenter = toCell.div(distCells.add(0.001));
  const distToCenterPx = distCells.mul(spacingUniform);

  const phase = distToCenterPx.div(wavelengthUniform).sub(phaseUniform);
  const wave = sin(phase.mul(Math.PI * 2));

  const distNorm = distToCenterPx.div(length(resUniform).mul(0.5));
  const falloff = exp(distNorm.mul(decayUniform).mul(-1));

  const offset = dirFromCenter.mul(wave).mul(amplitudeUniform).mul(falloff);
  const displacedLocal = displace(cellLocal, offset.mul(-1));

  const center = cellIndex.mul(spacingUniform).div(resUniform).add(0.5);
  const diameter = typeof dotSize === 'function' ? dotSize(center) : dotSize;
  const ink = typeof color === 'function' ? color(center) : vec3(color);
  const zeroScalar = vec2(0).x;
  const halfSize = zeroScalar.add(diameter).div(zeroScalar.add(spacingUniform).mul(2));

  const cellDevicePixels = zeroScalar.add(spacingUniform).mul(dprUniform);
  const antialiasWidth = zeroScalar.add(RIM_SOFTNESS_PX).div(cellDevicePixels);

  const builtInMask = (shape: 'circle' | 'cross'): TSLNode => {
    const sdf =
      shape === 'cross'
        ? signedDistanceFieldCross(displacedLocal, ...crossArms(halfSize))
        : signedDistanceFieldCircle(displacedLocal, halfSize);

    return smoothstep(antialiasWidth.negate(), antialiasWidth, sdf).oneMinus();
  };

  const inner = MARK_TILE_SIZE - MARK_TILE_PADDING * 2;
  const boxDevicePixels = zeroScalar.add(diameter).mul(dprUniform).max(1e-6);
  const atlasLevel = log2(float(inner).div(boxDevicePixels)).clamp(0, MARK_TILE_MAX_MIP_LEVEL);
  const customMask = (tile: MarkTile | null): TSLNode => {
    if (tile === null) return float(0);

    const { frame } = tile;
    const boxPoint = displacedLocal.div(halfSize.mul(2).max(1e-6)).add(0.5);
    const atlasUv = vec2(
      boxPoint.x.mul(frame.width).add(frame.x),
      boxPoint.y.oneMinus().mul(frame.height).add(frame.y),
    ).div(vec2(plan.width, plan.height));
    const read = texture(getMarkAtlasPlaceholder(), atlasUv, atlasLevel);

    read.referenceNode = atlasNode;

    const alpha = read.a;
    const fromBoxCenter = abs(boxPoint.sub(0.5));
    const insideBox = step(max(fromBoxCenter.x, fromBoxCenter.y), 0.5);

    return alpha.mul(insideBox);
  };

  const tileByMarkup = new Map(plan.tiles.map((tile) => [tile.markup, tile]));
  const markMask = (shape: DotShape): TSLNode =>
    typeof shape === 'string'
      ? builtInMask(shape)
      : customMask(tileByMarkup.get(shape.svg) ?? null);

  const dotMask = pickMarkMask(entries, cellIndex, markMask);

  const material = new MeshBasicNodeMaterial();

  material.transparent = true;
  material.colorNode = vec4(ink, step(halfSize, 0).oneMinus().mul(dotMask));

  return material;
}

function crossArms(
  halfSize: ShaderNodeObject<Node>,
): [ShaderNodeObject<Node>, ShaderNodeObject<Node>] {
  const armHalfThickness = halfSize.mul(CROSS_ARM_THICKNESS);
  const armHalfLength = halfSize.mul(Math.SQRT2).sub(armHalfThickness);

  return [armHalfLength, armHalfThickness];
}

function pickMarkMask(
  entries: readonly DotShape[],
  cellIndex: ShaderNodeObject<Node>,
  markMask: (shape: DotShape) => TSLNode,
): TSLNode {
  const lastEntry = entries[entries.length - 1];

  if (lastEntry === undefined) return float(0);
  if (entries.length === 1) return markMask(lastEntry);

  const maskByShape = new Map<string, TSLNode>();
  const maskFor = (shape: DotShape): TSLNode => {
    const shapeKey = typeof shape === 'string' ? shape : `svg:${shape.svg}`;
    const cached = maskByShape.get(shapeKey);

    if (cached !== undefined) return cached;

    const mask = markMask(shape);

    maskByShape.set(shapeKey, mask);

    return mask;
  };

  const shifted = cellIndex.add(HASH_DOMAIN_OFFSET);
  const cellSeed = stableHashUint(shifted.x.toUint().add(stableHashUint(shifted.y.toUint())));
  const pick = modInt(cellSeed, uint(entries.length)).toVar();

  let mask = maskFor(lastEntry);

  for (let index = entries.length - 2; index >= 0; index -= 1) {
    const entry = entries[index];

    if (entry !== undefined) mask = select(pick.equal(uint(index)), maskFor(entry), mask);
  }

  return mask;
}

function useInk(color: string | SampleAtPosition): TSLNode | SampleAtPosition {
  const colorUniform = useColorUniform(typeof color === 'string' ? color : UNUSED_COLOR);

  return typeof color === 'string' ? colorUniform : color;
}

export function DotFieldShader({
  shape,
  spacing,
  dotSize,
  color,
  speed,
  amplitude,
  wavelength,
  decay,
  center,
}: DotFieldShaderProps) {
  const shaderContext = useShaderContext();
  const resize = useResize();

  const { entries, key: shapeKey } = resolveMarkEntries(shape);

  const plan = useMemo(
    () => planMarkTiles(entries.flatMap((entry) => (typeof entry === 'string' ? [] : [entry.svg]))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shapeKey],
  );

  const atlasNode = useMemo(() => texture(getMarkAtlasPlaceholder()), []);

  useEffect(() => {
    for (const { markup, reason } of plan.rejections) {
      const problem =
        reason === 'no-svg-element'
          ? 'has no <svg> element'
          : 'has no usable box: it needs a viewBox, or a width and height in plain numbers or px';

      warnMarkOnce(
        `${reason}:${markup}`,
        `DotField: a custom mark ${problem}, so its cells draw nothing. Markup: ${describeMarkup(markup)}`,
      );
    }

    if (plan.tiles.length === 0) return;

    let cancelled = false;

    decodeMarkAtlas(plan)
      .then(({ atlas, failed }) => {
        for (const markup of failed) {
          warnMarkOnce(
            `decode-failed:${markup}`,
            `DotField: the browser could not decode a custom mark's SVG, so its cells draw nothing. Markup: ${describeMarkup(markup)}`,
          );
        }

        if (cancelled) {
          atlas.dispose();

          return;
        }

        atlasNode.value = atlas;
        shaderContext?.scheduler.requestRender();
      })
      .catch((error: unknown) => {
        warnMarkOnce(
          'atlas-failed',
          `DotField: could not build the custom mark atlas, so custom cells draw nothing. ${String(error)}`,
        );
      });

    return () => {
      cancelled = true;

      const installed = atlasNode.value;

      atlasNode.value = getMarkAtlasPlaceholder();
      if (installed !== getMarkAtlasPlaceholder()) installed.dispose();
      shaderContext?.scheduler.requestRender();
    };
  }, [plan, atlasNode, shaderContext]);

  const spacingUniform = useAnimatableUniform<number>(spacing);
  const dotSizeUniform = useAnimatableUniform<number>(typeof dotSize === 'function' ? 0 : dotSize);
  const diameter = typeof dotSize === 'function' ? dotSize : dotSizeUniform;
  const phaseUniform = useAnimatableSpeed(speed);
  const amplitudeUniform = useAnimatableUniform<number>(amplitude);
  const wavelengthUniform = useAnimatableUniform<number>(wavelength);
  const decayUniform = useAnimatableUniform<number>(decay);

  const ink = useInk(color);

  const centerUniform = useAnimatablePoint(center, { screenOrigin: true });

  const resVec = useMemo(() => new Vector2(1920, 1080), []);
  const resUniform = useMemo(() => uniform(resVec), [resVec]);

  const dprUniform = useMemo(
    () => uniform(resize.get()[2] || 1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const scheduler = shaderContext?.scheduler;
    const write = ([width, height, dpr]: ResizeValue) => {
      const rendererRatio = shaderContext?.renderer.three.getPixelRatio();

      dprUniform.value =
        rendererRatio !== undefined && rendererRatio > 0 ? rendererRatio : dpr || 1;
      if (width > 0 && height > 0) resVec.set(width, height);
      scheduler?.requestRender();
    };

    write(resize.get());

    return resize.on('change', write);
  }, [shaderContext, resize, resVec, dprUniform]);

  useEffect(() => {
    if (!shaderContext) return;

    const material = buildDotFieldMaterial({
      entries,
      plan,
      atlasNode,
      spacingUniform,
      dprUniform,
      dotSize: diameter,
      phaseUniform,
      amplitudeUniform,
      wavelengthUniform,
      decayUniform,
      centerUniform,
      resUniform,
      color: ink,
    });
    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    shaderContext.scene.add(mesh);
    shaderContext.scheduler.requestRender();

    return () => {
      shaderContext.scene.remove(mesh);
      shaderContext.scheduler.requestRender();
      try {
        material.dispose();
      } catch {}
      try {
        mesh.geometry.dispose();
      } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    shaderContext,
    shapeKey,
    plan,
    atlasNode,
    ink,
    spacingUniform,
    dprUniform,
    diameter,
    phaseUniform,
    amplitudeUniform,
    wavelengthUniform,
    decayUniform,
    centerUniform,
    resUniform,
  ]);

  return null;
}
