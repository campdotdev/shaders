import {
  type Camera,
  Color,
  LinearFilter,
  type Mesh,
  type RedFormat,
  RGBAFormat,
  Scene,
  type Texture,
  UnsignedByteType,
  type WebGPURenderer,
} from 'three/webgpu';

import {
  canRenderTo,
  isDeviceLost,
  type TargetType,
} from '../renderer-capabilities/renderer-capabilities.js';
import { createPassTarget } from '../texture-pass/pass-target.js';

export interface MeshPassOptions {
  mesh: Mesh;
  camera: Camera;
  type: TargetType;
  format?: typeof RGBAFormat | typeof RedFormat;
}

export interface MeshPass {
  readonly texture: Texture | null;
  readonly width: number;
  readonly height: number;
  render: () => void;
  resize: (width: number, height: number) => void;
  dispose: () => void;
}

const NO_LIGHT = new Color(0x000000);

export function createMeshPass(
  renderer: WebGPURenderer,
  { mesh, camera, type, format = RGBAFormat }: MeshPassOptions,
): MeshPass {
  const filter = LinearFilter;
  const targetType = canRenderTo(renderer, type, filter) ? type : UnsignedByteType;

  const scene = new Scene();

  scene.add(mesh);

  const sceneClearColor = Object.assign(new Color(), { a: 0 });

  const draw = () => {
    renderer.getClearColor(sceneClearColor);
    const sceneClearAlpha = renderer.getClearAlpha();

    renderer.setClearColor(NO_LIGHT, 0);
    try {
      void renderer.render(scene, camera);
    } finally {
      renderer.setClearColor(sceneClearColor, sceneClearAlpha);
    }
  };

  const pass = createPassTarget(
    renderer,
    { width: 1, height: 1, type: targetType, filter, format },
    draw,
    () => {
      scene.remove(mesh);
    },
  );

  if (isDeviceLost(renderer)) pass.dispose();

  return pass;
}
