import type { ShaderNodeObject } from 'three/tsl';
import {
  type Node,
  NodeMaterial,
  QuadMesh,
  type RedFormat,
  RGBAFormat,
  type Texture,
  type WebGPURenderer,
} from 'three/webgpu';

import {
  canRenderTo,
  isDeviceLost,
  type TargetFilter,
  type TargetType,
} from '../renderer-capabilities/renderer-capabilities.js';
import { createPassTarget } from './pass-target.js';

export interface TexturePassOptions {
  width: number;
  height: number;
  type: TargetType;
  filter: TargetFilter;
  format?: typeof RGBAFormat | typeof RedFormat;
}

export interface TexturePass {
  readonly texture: Texture | null;
  readonly width: number;
  readonly height: number;
  render: () => void;
  setNode: (node: Node | ShaderNodeObject<Node>) => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const inertPass: TexturePass = {
  texture: null,
  width: 0,
  height: 0,
  render: () => undefined,
  setNode: () => undefined,
  resize: () => undefined,
  dispose: () => undefined,
};

export function createTexturePass(
  renderer: WebGPURenderer,
  node: Node | ShaderNodeObject<Node>,
  { width, height, type, filter, format = RGBAFormat }: TexturePassOptions,
): TexturePass {
  if (!canRenderTo(renderer, type, filter) || isDeviceLost(renderer)) return inertPass;

  const material = new NodeMaterial();

  material.name = 'TexturePass';
  material.fragmentNode = node;
  const quad = new QuadMesh(material);

  const pass = createPassTarget(
    renderer,
    { width, height, type, filter, format },
    () => {
      quad.render(renderer);
    },
    () => {
      try {
        material.dispose();
      } catch {}
    },
  );

  return Object.assign(pass, {
    setNode(nextNode: Node | ShaderNodeObject<Node>) {
      if (!pass.texture) return;
      material.fragmentNode = nextNode;
      material.needsUpdate = true;
    },
  });
}
