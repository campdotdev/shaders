'use client';

import { useEffect } from 'react';

import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

import type { ShaderContextValue } from '../../context/shader-context.js';
import { useShaderContext } from '../use-shader-context/use-shader-context.js';
import type { ColorTSL } from '../use-shader-material/use-shader-material.js';
import { useStaticSceneHint } from '../use-static-hint/use-static-hint.js';
import { isStill, type SourceSpeeds } from './is-still.js';

export type SourceAlpha = 'opaque' | 'straight' | 'premultiplied';

export interface BuiltSource {
  colorNode: ColorTSL;
  dispose: () => void;
}

export interface SourceMountOptions {
  build: (shaderContext: ShaderContextValue) => ColorTSL | BuiltSource | null;
  bakedKey: string;
  speeds: SourceSpeeds;
  alpha?: SourceAlpha;
}

const isNode = (built: ColorTSL | BuiltSource): built is ColorTSL => 'isNode' in built;

const disposeQuietly = (dispose: () => void) => {
  try {
    dispose();
  } catch {}
};

function createMesh(colorNode: ColorTSL, alpha: SourceAlpha) {
  const material = new MeshBasicNodeMaterial();

  material.colorNode = colorNode;
  material.transparent = alpha !== 'opaque';
  material.premultipliedAlpha = alpha === 'premultiplied';

  return new Mesh(new PlaneGeometry(2, 2), material);
}

function mountSource(
  { scene }: ShaderContextValue,
  built: ColorTSL | BuiltSource | null,
  alpha: SourceAlpha,
): () => void {
  if (built === null) return () => undefined;

  const source = isNode(built) ? { colorNode: built, dispose: () => undefined } : built;
  const mesh = createMesh(source.colorNode, alpha);

  scene.add(mesh);

  return () => {
    scene.remove(mesh);
    disposeQuietly(() => mesh.material.dispose());
    disposeQuietly(() => mesh.geometry.dispose());
    disposeQuietly(source.dispose);
  };
}

export function useSourceMount({
  build,
  bakedKey,
  speeds,
  alpha = 'opaque',
}: SourceMountOptions): void {
  const shaderContext = useShaderContext();

  useStaticSceneHint(isStill(speeds));

  useEffect(() => {
    if (!shaderContext) return;

    const { scheduler } = shaderContext;
    const unmountSource = mountSource(shaderContext, build(shaderContext), alpha);

    scheduler.requestRender();

    return () => {
      unmountSource();
      scheduler.requestRender();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shaderContext, bakedKey]);
}
