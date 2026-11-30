// Draws one TSL node into a texture of its own, so a shader can read back an
// answer instead of working it out per pixel. Aurora draws its 60 slice
// colors into one, and each march step reads its texel (one pixel of a
// texture). Like the output stage and the wave field beside it, it is
// written against three's renderer alone, with no React.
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
  /**
   * Width of the texture, in texels. Each side is clamped to the longest
   * the device allows, so a node drawn by uv() still covers the whole
   * texture, with coarser texels along a clamped side.
   */
  width: number;
  /** Height of the texture, in texels, clamped the same way. */
  height: number;
  /**
   * What each channel of a texel holds: three's UnsignedByteType for 8-bit
   * color, HalfFloatType for 16-bit floats, or FloatType for full 32-bit
   * floats. A float keeps sign, values past 1, and fractions an 8-bit
   * channel would round away.
   */
  type: TargetType;
  /**
   * How a read between texel centers blends: NearestFilter returns the
   * nearest texel as stored, LinearFilter mixes the four around it.
   */
  filter: TargetFilter;
  /**
   * How many channels a texel holds: RGBAFormat for four, RedFormat for one.
   * A one-channel texture keeps only the node's first component and stores
   * a quarter of the bytes, which a pass drawn every frame saves on every
   * write and every read. Defaults to RGBAFormat.
   */
  format?: typeof RGBAFormat | typeof RedFormat;
}

export interface TexturePass {
  /**
   * The texture the node is drawn into. Null when the renderer cannot draw
   * into the requested type, after a lost device, and after dispose. The
   * consumer then works the value out inline instead.
   */
  readonly texture: Texture | null;
  /**
   * The texture's width in texels, as allocated: the requested width,
   * clamped to the device's limit. 0 while `texture` is null.
   */
  readonly width: number;
  /** The texture's height in texels, clamped the same way. 0 while `texture` is null. */
  readonly height: number;
  /** Draw the node into the texture, once per call. */
  render: () => void;
  /**
   * Draw a different node from the next render on. The texture object stays
   * the same, so a texture node bound to it stays bound. The renderer
   * compiles the new node's shader on that render.
   */
  setNode: (node: Node | ShaderNodeObject<Node>) => void;
  /**
   * Change the texture's size in texels, clamped as the options' width and
   * height are. The texture object stays the same, so a texture node bound
   * to it stays bound. A new size throws away the contents until the next
   * render, and the same size changes nothing.
   */
  resize: (width: number, height: number) => void;
  /** Release the texture and the material. The renderer stays the caller's. */
  dispose: () => void;
}

// What a renderer that cannot use the requested target gets: a pass with
// nothing behind it, whose null texture tells the consumer to fall back.
const inertPass: TexturePass = {
  texture: null,
  width: 0,
  height: 0,
  render: () => {
    // No target to draw into.
  },
  setNode: () => {
    // No material to draw with.
  },
  resize: () => {
    // No target to resize.
  },
  dispose: () => {
    // Nothing was allocated.
  },
};

export function createTexturePass(
  renderer: WebGPURenderer,
  node: Node | ShaderNodeObject<Node>,
  { width, height, type, filter, format = RGBAFormat }: TexturePassOptions,
): TexturePass {
  if (!canRenderTo(renderer, type, filter) || isDeviceLost(renderer)) return inertPass;

  // ----------------------------------------------------------------------------
  // The quad and the target
  // ----------------------------------------------------------------------------

  // One quad that covers the target, so the node runs once per texel. Inside
  // the node, uv() is that texel's 0..1 position. fragmentNode replaces the
  // material's whole output, so the node's value lands in the texel as is,
  // with no lighting, tone mapping, or color-space conversion.
  const material = new NodeMaterial();

  material.name = 'TexturePass';
  material.fragmentNode = node;
  const quad = new QuadMesh(material);

  // The target, from the helper the mesh pass shares (./pass-target.ts). It
  // clamps the size, notices a lost device, and drops the target when a
  // draw throws. When the target goes, the material goes with it, and from
  // there `texture` reads null and every call is a no-op.
  //
  // The material dispose can throw. Disposing three's renderer clears its
  // records of every material it drew, and a later dispose of one of those
  // materials reads a cleared record and throws. ShaderScene disposes its
  // renderer before its children's cleanups run, so a component that
  // disposes this pass on unmount always meets that case. The renderer has
  // already dropped its references to the material's pipeline by then, so
  // swallowing the throw leaves nothing behind.
  const passTarget = createPassTarget(renderer, { width, height, type, filter, format }, () => {
    try {
      material.dispose();
    } catch {
      // The renderer is already gone, see above.
    }
  });

  return {
    get texture() {
      return passTarget.target?.texture ?? null;
    },

    get width() {
      return passTarget.target?.width ?? 0;
    },

    get height() {
      return passTarget.target?.height ?? 0;
    },

    render() {
      passTarget.drawInto(() => {
        quad.render(renderer);
      });
    },

    // needsUpdate is what makes the renderer compile the material's program
    // again on its next draw, as it does for the output stage's quad.
    setNode(nextNode) {
      if (passTarget.target === null) return;
      material.fragmentNode = nextNode;
      material.needsUpdate = true;
    },

    resize(nextWidth, nextHeight) {
      passTarget.resize(nextWidth, nextHeight);
    },

    dispose() {
      passTarget.drop();
    },
  };
}
