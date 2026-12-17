// The render target behind a pass, and the three things every pass has to
// get right about it: a lost device, a size past the device's limit, and a
// resize a shader reads before the next draw. The texture pass draws a quad
// into one and the mesh pass draws a mesh, so the handling lives here once.
// Private to the runtime: nothing exports it from the engine barrel.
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
  /** Width of the texture, in texels, clamped to the longest side the device allows. */
  width: number;
  /** Height of the texture, in texels, clamped the same way. */
  height: number;
  /** What each channel of a texel holds. The caller checks the renderer can draw into it. */
  type: TargetType;
  /** How a read between texel centers blends. */
  filter: TargetFilter;
  /** How many channels a texel holds: RGBAFormat for four, RedFormat for one. */
  format: typeof RGBAFormat | typeof RedFormat;
}

/**
 * Bind the target for each draw and restore the previous target afterward.
 * Disposal, device loss, or a failed draw releases the target and calls
 * `onDrop` once. The pass then reports a null texture and zero size.
 */
export function createPassTarget(
  renderer: WebGPURenderer,
  { width, height, type, filter, format }: PassTargetOptions,
  draw: () => void,
  onDrop: () => void,
) {
  // A render target is a texture the GPU can draw into instead of the canvas.
  // Every backend that renders to a texel type renders to its one-channel
  // and four-channel formats alike, so the format needs no check of its own.
  // Clamping keeps a read past the edge on the edge texel. Nothing here
  // tests depth, and the texture is read at the one size it was drawn at,
  // so it keeps no depth buffer and no mipmaps (smaller copies for reading
  // it shrunk). A side past the device's limit would fail to allocate, so
  // every size is clamped to it.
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

  // Release the target and forget it. Nothing recreates it, so from here
  // `target` reads null and every later call is a no-op.
  const drop = () => {
    if (target === null) return;
    target.dispose();
    target = null;
    onDrop();
  };

  // Read the target on demand. A lost device is noticed here, on
  // whichever call comes first, so `target` goes null without waiting for a
  // draw: three only flags the loss and turns later draws into no-ops.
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

    // The finally block puts the earlier target back even when the draw
    // throws, so the scene can't be left drawing into this texture. The
    // throw stops here and the target is dropped, so the caller's frame
    // carries on.
    //
    // A lost device is expected, and the scene reports it. Any other throw
    // is a bug, most often a material three could not build, and it leaves
    // whatever reads this texture blank. So it is logged: without the log
    // the only sign is the missing drawing.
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

    // setSize keeps the texture object and frees its GPU memory, which three
    // allocates again at the new size on the next draw into it. Marking the
    // texture for update lets a shader that samples it before that draw bind
    // the new allocation (the resize-rebind gotcha in docs/agents/tsl.md).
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
