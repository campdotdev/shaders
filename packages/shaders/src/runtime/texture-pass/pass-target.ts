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

export interface PassTarget {
  /** The render target, or null after a lost device or a drop. */
  readonly target: RenderTarget | null;
  /**
   * Bind the target, run `draw`, and put back whatever target was bound
   * before. A draw that throws drops the target, and the throw stops here:
   * it is logged with console.error unless the device is lost.
   * Does nothing once the target is gone.
   */
  drawInto: (draw: () => void) => void;
  /** Change the target's size in texels, clamped. The same size changes nothing. */
  resize: (width: number, height: number) => void;
  /** Release the target for good. Every later call is a no-op. */
  drop: () => void;
}

/**
 * Allocate a render target for a pass. `onDrop` runs once, when the target
 * is released: on `drop`, on a lost device, or on a draw that throws. The
 * pass releases what it drew with there.
 */
export function createPassTarget(
  renderer: WebGPURenderer,
  { width, height, type, filter, format }: PassTargetOptions,
  onDrop: () => void,
): PassTarget {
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

  // Whether the target is still there. A lost device is noticed here, on
  // whichever call comes first, so `target` goes null without waiting for a
  // draw: three only flags the loss and turns later draws into no-ops.
  const alive = () => {
    if (target !== null && isDeviceLost(renderer)) drop();

    return target !== null;
  };

  return {
    get target() {
      alive();

      return target;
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
    drawInto(draw) {
      if (!alive() || target === null) return;
      const previousTarget = renderer.getRenderTarget();

      try {
        renderer.setRenderTarget(target);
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
    resize(nextWidth, nextHeight) {
      if (!alive() || target === null) return;
      const sideX = clampSide(nextWidth);
      const sideY = clampSide(nextHeight);

      if (sideX === target.width && sideY === target.height) return;
      target.setSize(sideX, sideY);
      target.texture.needsUpdate = true;
    },

    drop,
  };
}
