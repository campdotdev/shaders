import {
  ClampToEdgeWrapping,
  type RedFormat,
  RenderTarget,
  type RGBAFormat,
  type WebGPURenderer,
} from 'three/webgpu';

import {
  isDeviceLost,
  maxTextureSide,
  type TargetFilter,
  type TargetType,
} from '../renderer-capabilities/renderer-capabilities.js';

export interface PassTargetOptions {
  width: number;
  height: number;
  type: TargetType;
  filter: TargetFilter;
  format: typeof RGBAFormat | typeof RedFormat;
}

export function createPassTarget(
  renderer: WebGPURenderer,
  { width, height, type, filter, format }: PassTargetOptions,
  draw: () => void,
  onDrop: () => void,
) {
  const maxSide = maxTextureSide(renderer);
  const clampSide = (side: number) => Math.min(side, maxSide);
  let target: RenderTarget | null = new RenderTarget(clampSide(width), clampSide(height), {
    type,
    format,
    minFilter: filter,
    magFilter: filter,
    wrapS: ClampToEdgeWrapping,
    wrapT: ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  });

  const drop = () => {
    if (target === null) return;
    target.dispose();
    target = null;
    onDrop();
  };

  const currentTarget = () => {
    if (target !== null && isDeviceLost(renderer)) drop();

    return target;
  };

  return {
    get texture() {
      return currentTarget()?.texture ?? null;
    },

    get width() {
      return currentTarget()?.width ?? 0;
    },

    get height() {
      return currentTarget()?.height ?? 0;
    },

    render() {
      const current = currentTarget();

      if (!current) return;
      const previousTarget = renderer.getRenderTarget();

      try {
        renderer.setRenderTarget(current);
        draw();
      } catch (error) {
        if (!isDeviceLost(renderer)) console.error('[shaders] a pass failed to draw:', error);
        drop();
      } finally {
        renderer.setRenderTarget(previousTarget);
      }
    },

    resize(nextWidth: number, nextHeight: number) {
      const current = currentTarget();

      if (!current) return;
      const sideX = clampSide(nextWidth);
      const sideY = clampSide(nextHeight);

      if (sideX === current.width && sideY === current.height) return;
      current.setSize(sideX, sideY);
      current.texture.needsUpdate = true;
    },

    dispose: drop,
  };
}
