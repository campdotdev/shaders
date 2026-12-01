// Draws one mesh into a texture of its own, through a camera, so a shader
// can read back the finished drawing. The texture pass beside it draws a
// single quad, which is no use for geometry: the Ribbon draws its strand
// mesh into one of these and then shapes the summed light in its quad (ADR
// 0008). It shares the texture pass's target handling, and like it is
// written against three's renderer alone, with no React.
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
  /**
   * The mesh to draw. It stays the caller's: the pass never disposes its
   * geometry or material. A mesh has one parent, so the pass takes it out
   * of any scene it was in.
   */
  mesh: Mesh;
  /** The camera the mesh is drawn through. It stays the caller's too. */
  camera: Camera;
  /**
   * What each channel of a texel holds: three's UnsignedByteType for 8-bit
   * values, HalfFloatType for 16-bit floats, or FloatType for full 32-bit
   * floats. Where the renderer can't draw into the float type asked for,
   * the pass draws into 8 bits instead, which clips each channel at 1.
   */
  type: TargetType;
  /**
   * How many channels a texel holds: RGBAFormat for four, RedFormat for one.
   * Defaults to RGBAFormat.
   */
  format?: typeof RGBAFormat | typeof RedFormat;
}

export interface MeshPass {
  /** The texture the mesh is drawn into. Null after a lost device and after dispose. */
  readonly texture: Texture | null;
  /** The texture's width in texels, clamped to the device's limit. 0 while `texture` is null. */
  readonly width: number;
  /** The texture's height in texels, clamped the same way. 0 while `texture` is null. */
  readonly height: number;
  /** Clear the texture and draw the mesh into it, once per call. */
  render: () => void;
  /**
   * Change the texture's size in texels. It starts at 1 by 1. The texture
   * object stays the same, so a texture node bound to it stays bound. A new
   * size throws away the contents until the next render.
   */
  resize: (width: number, height: number) => void;
  /** Release the texture. The mesh, the camera, and the renderer stay the caller's. */
  dispose: () => void;
}

// What the texture is cleared to before each draw: no light in any channel.
const NO_LIGHT = new Color(0x000000);

export function createMeshPass(
  renderer: WebGPURenderer,
  { mesh, camera, type, format = RGBAFormat }: MeshPassOptions,
): MeshPass {
  // ----------------------------------------------------------------------------
  // The target
  // ----------------------------------------------------------------------------

  // The texture is read back at the size it was drawn at, one texel per
  // pixel, so the filter only matters where a side was clamped to the
  // device's limit and the texture is stretched. Linear blends the stretch.
  // A full float can't always be filtered, so the check below asks about
  // both, and every backend filters an 8-bit texture.
  const filter = LinearFilter;
  const targetType = canRenderTo(renderer, type, filter) ? type : UnsignedByteType;

  // three's renderer draws scenes, not bare meshes, so the mesh gets a scene
  // of its own with nothing else in it.
  const scene = new Scene();

  scene.add(mesh);

  // The target, from the helper the texture pass shares. It starts at 1 by
  // 1, and the caller sizes it to its canvas. When the target goes, the
  // mesh leaves the pass's scene, and from there every call is a no-op.
  const passTarget = createPassTarget(
    renderer,
    { width: 1, height: 1, type: targetType, filter, format },
    () => {
      scene.remove(mesh);
    },
  );

  // A renderer that has already lost its device can draw nothing.
  if (isDeviceLost(renderer)) passTarget.drop();

  // ----------------------------------------------------------------------------
  // The draw
  // ----------------------------------------------------------------------------

  // Where the scene's own clear color waits while the pass draws.
  // getClearColor copies the color into whatever it is handed, and
  // @types/three 0.170 types that as three's Color4, a Color with an alpha
  // `a`, which three doesn't export. So this is a Color with an `a` of its
  // own. The copy fills in the color only, and the alpha is read on its own
  // below.
  const sceneClearColor = Object.assign(new Color(), { a: 0 });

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

    // three clears a target before it draws into it, to the renderer's clear
    // color. A mesh that adds light needs to start from none, whatever the
    // scene clears to, so the pass swaps in transparent black for its own
    // draw and puts the scene's color back, also when the draw throws.
    render() {
      passTarget.drawInto(() => {
        renderer.getClearColor(sceneClearColor);
        const sceneClearAlpha = renderer.getClearAlpha();

        renderer.setClearColor(NO_LIGHT, 0);
        try {
          // Once the renderer is initialized, render() draws at once. three
          // types it as possibly a promise, for a renderer still starting up.
          void renderer.render(scene, camera);
        } finally {
          renderer.setClearColor(sceneClearColor, sceneClearAlpha);
        }
      });
    },

    resize(width, height) {
      passTarget.resize(width, height);
    },

    dispose() {
      passTarget.drop();
    },
  };
}
