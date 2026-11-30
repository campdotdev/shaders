// The Ribbon's pre-pass: everything that draws the strands into a texture
// before the scene draws. It builds the strand mesh, the material that
// places and lights each strand, and the camera, and hands them to a mesh
// pass (src/runtime/mesh-pass). The Ribbon's quad in ./shader.tsx then
// reads the texture. No React here, so the lifecycle in shader.tsx stays
// one effect.
import { max, type ShaderNodeObject, uniform, varying, vec4 } from 'three/tsl';
import {
  AdditiveBlending,
  HalfFloatType,
  Mesh,
  type Node,
  NodeMaterial,
  OrthographicCamera,
  RedFormat,
  type Texture,
} from 'three/webgpu';

import {
  createStrandGeometry,
  extrudeStrand,
  ribbonPath,
  strandAttributes,
  strandProfile,
  type TSLNode,
} from '../../engine.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';
import type { ResizeSignal, ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { createMeshPass } from '../../runtime/mesh-pass/mesh-pass.js';

type TSLValue = ShaderNodeObject<Node>;

// ----------------------------------------------------------------------------
// Constants
// ----------------------------------------------------------------------------

// How many points along each strand the mesh holds. The ribbon is drawn as
// straight segments between them, so more follow a tight bend more smoothly
// and cost more vertices. At 361 a segment is a few pixels long on a wide
// canvas.
const SAMPLE_COUNT = 361;

// The ribbon's shape, in ribbonPath's units, where one unit is the canvas
// height. These become props at a later gate of SHA-333.
//   - WIDTH: the ribbon's width where it lies flat.
//   - SWING: how far its center line strays to either side.
//   - WAVELENGTH: the length of its longest wave.
//   - TWIST: turn-overs per unit, each one a knot.
//   - CURL: the bend across its width, 0 flat to 1 a shallow trough.
const WIDTH = 0.25;
const SWING = 0.15;
const WAVELENGTH = 1.6;
const TWIST = 0.8;
const CURL = 0.3;

// How far the ribbon is turned on the canvas, in degrees, counter-clockwise
// from level.
const ANGLE = 12;

// How much energy one strand adds at its center line. Energy is this
// Source's word for the summed light before it is shaped into a color. At
// 0.3, a lone strand is dim, and four or more crossing at one pixel pass 1.
// Higher brightens every strand and widens the knots' burnt-out cores.
const STRAND_ENERGY = 0.3;

// How strongly the far side fades, from 0 to 1. It scales every depth cue
// below. At 0 the ribbon has none: every strand draws alike. At 1 the
// farthest strand vanishes. This becomes a prop at a later gate of SHA-333.
const FAR_SIDE_FADE = 0.7;

// The depth cues, each at full fade. A strand as near as it gets draws
// NEAR_WIDEN wider and NEAR_BRIGHTEN brighter than one level with the
// ribbon's center line: 0.6 is 60% more. A strand as far as it gets draws
// FAR_THIN thinner: 0.5 is half the width. Raising any of them makes the
// ribbon read as more solid, and past about 1 the near edge looks like a
// separate band.
const NEAR_WIDEN = 0.6;
const NEAR_BRIGHTEN = 0.6;
const FAR_THIN = 0.5;

// How far the ribbon runs past the longest line across the canvas at each
// end, in units, so no strand's end ever shows.
const OVERHANG = 0.2;

// Where the camera stands on the z axis and how far it sees, in units. An
// orthographic camera draws a point at the same place whatever its depth,
// so these only have to keep the whole ribbon between the camera and its
// far limit.
const CAMERA_DISTANCE = 500;
const CAMERA_REACH = 1000;

// ----------------------------------------------------------------------------
// The pass
// ----------------------------------------------------------------------------

export interface StrandPassInputs {
  /** The scene's plumbing: the renderer, the scheduler, and the pre-pass registry. */
  shaderContext: ShaderContextValue;
  /** The canvas size, which the texture and the camera follow. */
  resize: ResizeSignal;
  /** How many strands the mesh holds. A change builds a new pass. */
  strandCount: number;
  /** How thick one strand is, in CSS pixels, as a float node. */
  strandWidth: TSLNode;
  /** The drift phase that moves the ribbon's waves, as a float node. */
  driftPhase: TSLNode;
  /** How far the twist has rolled along the ribbon, in turn-overs, as a float node. */
  twistPhase: TSLNode;
}

export interface StrandPass {
  /**
   * The strands' summed energy, one channel, at the canvas's size in device
   * pixels. A half float where the renderer can draw into one, so crossings
   * keep sums past 1. Otherwise 8 bits, which clip at 1 (ADR 0008).
   */
  texture: Texture;
  /** Stop drawing and release the mesh, the material, and the texture. */
  dispose: () => void;
}

/**
 * Build the strand mesh and register the pre-pass that draws it. Returns
 * null on a renderer that has lost its device, where nothing can draw.
 */
export function createStrandPass({
  shaderContext,
  resize,
  strandCount,
  strandWidth,
  driftPhase,
  twistPhase,
}: StrandPassInputs): StrandPass | null {
  const renderer = shaderContext.renderer.three;

  // ---------------------------------------------
  // The mesh
  // ---------------------------------------------
  // One strip of triangles per strand. The mesh holds no positions, only
  // each vertex's place on its strand, and the material below decides where
  // every vertex lands.
  const geometry = createStrandGeometry({ strands: strandCount, samples: SAMPLE_COUNT });

  // How long the ribbon is, in units. `fit` below sets it from the canvas's
  // shape. A uniform is a value the shader reads that JS can change without
  // a rebuild.
  const ribbonLength = uniform(1);

  // The ribbon at a point: one call for the strand's position and one for
  // its near-side amount. The shader only keeps the math an output it uses
  // depends on, so asking twice costs no more than each answer does alone.
  const ribbonAt = (along: TSLValue, across: TSLValue, seed: TSLValue) =>
    ribbonPath(along, across, seed, driftPhase, {
      length: ribbonLength,
      width: WIDTH,
      swing: SWING,
      wavelength: WAVELENGTH,
      twist: TWIST,
      twistPhase,
      curl: CURL,
    });

  // ---------------------------------------------
  // The near side
  // ---------------------------------------------
  // An orthographic camera draws a far strand exactly like a near one, so
  // the depth has to be painted on. nearSide runs from -1, as far from the
  // viewer as a strand gets, to 1, as near. max() splits it into two
  // amounts from 0 to 1, of which at most one is above 0: how near the
  // strand is, and how far.
  const { across, seed, along } = strandAttributes();
  const { nearSide } = ribbonAt(along, across, seed);
  const near = max(nearSide, 0);
  const far = max(nearSide.negate(), 0);

  // The strand's own width: wider toward the viewer and thinner away. Each
  // term is a share of the width, scaled by the fade. Level with the center
  // line both terms are 0 and the width is strandWidth as given. This runs
  // per vertex, so one strand swells and thins along its length as the
  // twist carries it around. strandProfile dims a strand asked to be
  // thinner than it can be drawn, so the far side loses light this way too.
  const widthScale = near.mul(NEAR_WIDEN).sub(far.mul(FAR_THIN)).mul(FAR_SIDE_FADE).add(1);
  const widthHere = widthScale.mul(strandWidth);

  // The strand's brightness: up toward the viewer, and down to nothing at
  // the farthest point when the fade is 1. oneMinus() flips the far
  // amount, so 0 keeps all the light and 1 keeps none.
  const brightness = near
    .mul(NEAR_BRIGHTEN * FAR_SIDE_FADE)
    .add(1)
    .mul(far.mul(FAR_SIDE_FADE).oneMinus());

  // ---------------------------------------------
  // The vertex and pixel stages
  // ---------------------------------------------
  // The vertex stage is the part of a shader that runs once per vertex and
  // says where it lands. extrudeStrand asks the path where the strand is,
  // projects that through the camera, and pushes the vertex sideways to
  // make a strip widthHere CSS pixels thick.
  const strand = extrudeStrand(
    (pathAlong: TSLValue, pathAcross: TSLValue, pathSeed: TSLValue) =>
      ribbonAt(pathAlong, pathAcross, pathSeed).position,
    { strandWidth: widthHere },
  );

  // The pixel stage: a bell curve across the strip, 1 on the strand's center
  // line and about 0 at its edges, times the strand's energy. varying()
  // carries a value worked out per vertex to the pixels, blended across
  // each triangle, so no pixel runs the path again.
  const energy = strandProfile(strand.distance, varying(widthHere))
    .mul(varying(brightness))
    .mul(STRAND_ENERGY);

  const material = new NodeMaterial();

  material.name = 'RibbonStrands';
  material.vertexNode = strand.position;
  // fragmentNode replaces the material's whole output, so the energy lands
  // in the texel as is. The texture has one channel, red, and the other
  // three components go nowhere. Alpha is 1 because three's additive blend
  // multiplies the color by it.
  material.fragmentNode = vec4(energy, 0, 0, 1);
  // Additive blending adds each pixel a strand draws to what is already in
  // the texture, instead of replacing it. Where strands cross, their
  // energies sum, which is what makes a knot bright. three treats a blended
  // material as transparent. Nothing here tests or writes depth: every
  // strand adds its light whichever is in front, the same on both backends
  // (the no-depth gotcha in docs/agents/tsl.md).
  material.blending = AdditiveBlending;
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;

  const mesh = new Mesh(geometry, material);

  // The path runs along x. Turning the mesh about z, the axis that points
  // out of the canvas, tilts the ribbon on screen. three takes radians.
  mesh.rotation.z = (ANGLE * Math.PI) / 180;

  // ---------------------------------------------
  // The camera
  // ---------------------------------------------
  // Orthographic: no perspective, so the ribbon is drawn flat and a strand's
  // depth changes nothing about where it lands. It shows y from -0.5 to
  // 0.5, which makes one unit the canvas height. `fit` sets left and right
  // from the canvas's shape, so a wider canvas shows more of the ribbon
  // without stretching it.
  const camera = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, CAMERA_REACH);

  camera.position.z = CAMERA_DISTANCE;

  // ---------------------------------------------
  // The texture
  // ---------------------------------------------
  // One channel of half floats. A half float holds values past 1, so a knot
  // where twenty strands cross keeps its real sum for the quad to shape. An
  // 8-bit channel would clip at 1. One channel stores a quarter of the
  // bytes an RGBA texel would.
  const pass = createMeshPass(renderer, {
    mesh,
    camera,
    type: HalfFloatType,
    format: RedFormat,
  });
  const strandTexture = pass.texture;

  const release = () => {
    pass.dispose();
    geometry.dispose();
    try {
      material.dispose();
    } catch {
      // The renderer is already gone: ShaderScene disposes it before its
      // children's cleanups run, and a material it drew then throws here.
    }
  };

  if (strandTexture === null) {
    release();

    return null;
  }

  // Fit the texture, the camera, and the ribbon's length to the canvas. The
  // texture is the canvas's size in device pixels: the CSS size times the
  // renderer's pixel ratio, not the drawing buffer, which still holds the
  // old size when a zoom reaches this listener before the renderer
  // resizes. A collapsed canvas reports 0, and keeps the last fit.
  //
  // The canvas's diagonal is the longest line across it, so a ribbon that
  // long, centered, passes both edges at any angle. The write asks for a
  // frame, because a parked scene would otherwise keep showing the old size
  // (the bare-uniform-write gotcha in docs/agents/tsl.md).
  const fit = ([width, height]: ResizeValue) => {
    if (width <= 0 || height <= 0) return;
    const aspect = width / height;
    const pixelRatio = renderer.getPixelRatio();

    camera.left = -aspect / 2;
    camera.right = aspect / 2;
    camera.updateProjectionMatrix();
    ribbonLength.value = Math.hypot(aspect, 1) + OVERHANG * 2;
    pass.resize(Math.round(width * pixelRatio), Math.round(height * pixelRatio));
    shaderContext.scheduler.requestRender();
  };

  fit(resize.get());
  const stopFitting = resize.on('change', fit);

  // The output stage draws pre-passes ahead of the scene pass in the same
  // frame, so the quad always reads this frame's strands, and the redraw
  // after a resize draws them at the new size first (the draw-order gotcha
  // in docs/agents/tsl.md).
  const removePrePass = shaderContext.registerPrePass(pass.render);

  return {
    texture: strandTexture,
    dispose() {
      removePrePass();
      stopFitting();
      release();
    },
  };
}
