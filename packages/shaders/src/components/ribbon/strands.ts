// The Ribbon's pre-pass: everything that draws the strands into a texture
// before the scene draws. It builds the strand mesh, the material that
// places, colors, and lights each strand, and the camera, and hands them to
// a mesh pass (src/runtime/mesh-pass). The Ribbon's quad in ./shader.tsx
// then reads the texture. No React here: shader.tsx owns the lifecycle.
import { max, mix, type ShaderNodeObject, uniform, varying, vec4 } from 'three/tsl';
import {
  AdditiveBlending,
  HalfFloatType,
  Mesh,
  type Node,
  NodeMaterial,
  OrthographicCamera,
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
import { pulseLight, type PulseSlots } from './pulses.js';
import { stripeColor, type StripeInputs } from './stripes.js';
import type { RibbonTuningUniforms } from './tuning.js';

type TSLValue = ShaderNodeObject<Node>;

// ----------------------------------------------------------------------------
// Constants
// ----------------------------------------------------------------------------

// How much thinner a strand draws at its farthest than level with the
// ribbon's center line, at a depthContrast of 1. 0.5 is half the width. Higher
// makes the far side finer, and strandProfile dims what it can't draw
// thinner.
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

/** The Ribbon's shape props, each a float uniform the shader reads. */
export interface RibbonShape {
  /** How thick one strand is, in CSS pixels. */
  strandWidth: TSLNode;
  /** How wide the ribbon is where it lies flat, in units of the canvas height. */
  width: TSLNode;
  /** How far the ribbon's center line strays to either side, in units. */
  swing: TSLNode;
  /** The length of the ribbon's longest wave, in units. */
  wavelength: TSLNode;
  /**
   * How far the ribbon is turned on the canvas, in degrees. Read on the CPU
   * before each draw, so it needs the uniform's value and not just its node.
   */
  angle: { value: number };
  /** How many times the ribbon turns over per unit of its length. */
  twist: TSLNode;
  /** The bend across the ribbon's width, 0 flat to 1 a shallow trough. */
  curl: TSLNode;
  /** How strongly the near and far sides differ, 0 for no depth cue to 1 where the farthest strand vanishes. */
  depthContrast: TSLNode;
}

/**
 * What the Ribbon's color props give the stripes: the two colors and the
 * stripe count as uniforms, and how far the stripes have drifted as a node.
 * The feel constants come from the tuning rig instead.
 */
export type RibbonStripes = Omit<StripeInputs, 'deepShade' | 'softness'>;

export interface StrandPassInputs {
  /** The scene's plumbing: the renderer, the scheduler, and the pre-pass registry. */
  shaderContext: ShaderContextValue;
  /** The canvas size, which the texture and the camera follow. */
  resize: ResizeSignal;
  /** How many strands the mesh holds. A change builds a new pass. */
  strandCount: number;
  /** How many points along each strand the mesh holds. A change builds a new pass. */
  sampleCount: number;
  /** The shape props, as uniforms. */
  shape: RibbonShape;
  /** The colors, the stripe count, and the stripes' drift. */
  stripes: RibbonStripes;
  /** The drift phase that moves the ribbon's waves, as a float node. */
  driftPhase: TSLNode;
  /** How far the twist has rolled along the ribbon, in turn-overs, as a float node. */
  twistPhase: TSLNode;
  /** The live pulses, which ./use-hover-pulses.ts launches (./pulses.ts). */
  pulses: PulseSlots;
  /** TEMPORARY: the feel constants, as uniforms (./tuning.ts). */
  tuning: RibbonTuningUniforms;
}

export interface StrandPass {
  /**
   * The strands' summed light, at the canvas's size in device pixels. Red,
   * green, and blue hold each strand's color times its energy, added up
   * over every strand that crosses the texel. Alpha holds the energy alone,
   * added up the same way. A half float where the renderer can draw into
   * one, so crossings keep sums past 1. Otherwise 8 bits, which clip at 1
   * (ADR 0008).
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
  sampleCount,
  shape,
  stripes,
  driftPhase,
  twistPhase,
  pulses,
  tuning,
}: StrandPassInputs): StrandPass | null {
  const renderer = shaderContext.renderer.three;

  // ---------------------------------------------
  // The mesh
  // ---------------------------------------------
  // One strip of triangles per strand. The mesh holds no positions, only
  // each vertex's place on its strand, and the material below decides where
  // every vertex lands.
  const geometry = createStrandGeometry({ strands: strandCount, samples: sampleCount });

  // How long the ribbon is, in units. `fit` below sets it from the canvas's
  // shape. A uniform is a value the shader reads that JS can change without
  // a rebuild.
  const ribbonLength = uniform(1);

  // How tall the canvas is, in CSS pixels. `fit` below keeps it current.
  // The pulses use it to turn a reach in CSS pixels into units.
  const canvasHeight = uniform(1);

  // The ribbon at a point: one call for the strand's position and one for
  // its near-side amount. The shader only keeps the math an output it uses
  // depends on, so asking twice costs no more than each answer does alone.
  //
  // The two phases default to now. A pulse passes the phases it launched
  // with instead, to ask where a strand was back then.
  const ribbonAt = (
    along: TSLValue,
    across: TSLValue,
    seed: TSLValue,
    drift: TSLNode = driftPhase,
    twistRolled: TSLNode = twistPhase,
  ) =>
    ribbonPath(along, across, seed, drift, {
      length: ribbonLength,
      width: shape.width,
      swing: shape.swing,
      wavelength: shape.wavelength,
      twist: shape.twist,
      twistPhase: twistRolled,
      curl: shape.curl,
      // TEMPORARY: only the path's own feel constants, by name.
      tuning: {
        swayRatio2: tuning.swayRatio2,
        swayRatio3: tuning.swayRatio3,
        swayShare2: tuning.swayShare2,
        swayShare3: tuning.swayShare3,
        depthSway: tuning.depthSway,
        spacingShift: tuning.spacingShift,
        wobbleSize: tuning.wobbleSize,
        wobbleRate: tuning.wobbleRate,
      },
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
  // term is a share of the width, scaled by depthContrast, which scales every
  // depth cue here: at 0 the ribbon has none and every strand draws alike,
  // and at 1 the farthest strand vanishes. Level with the center line both
  // terms are 0 and the width is strandWidth as given. This runs
  // per vertex, so one strand swells and thins along its length as the
  // twist carries it around. strandProfile dims a strand asked to be
  // thinner than it can be drawn, so the far side loses light this way too.
  const widthScale = near
    .mul(tuning.nearWiden)
    .sub(far.mul(FAR_THIN))
    .mul(shape.depthContrast)
    .add(1);
  const widthHere = widthScale.mul(shape.strandWidth);

  // The strand's brightness: up toward the viewer, and down to nothing at
  // the farthest point when depthContrast is 1. oneMinus() flips the far
  // amount, so 0 keeps all the light and 1 keeps none.
  const depthCue = near
    .mul(tuning.nearBrighten)
    .mul(shape.depthContrast)
    .add(1)
    .mul(far.mul(shape.depthContrast).oneMinus());

  // Each strand's own brightness, so single strands stand out where they
  // bunch. The seed is a random number from 0 to 1 that is fixed per
  // strand, and mix() places the strand between the dimmest, 1 minus the
  // spread, and the brightest, 1.
  const ownBrightness = depthCue.mul(mix(tuning.brightnessSpread.oneMinus(), 1, seed));

  // ---------------------------------------------
  // The pulse
  // ---------------------------------------------
  // A pulse is light that launches from the path a cursor swept across
  // the ribbon and runs outward along the strands that path crossed, both
  // ways, then fades. pulseLight is how much pulse this vertex shows, from
  // 0 to 1: the brightest of the live pulses (./pulses.ts).
  const pulse = pulseLight({
    slots: pulses,
    along,
    across,
    seed,
    ribbonLength,
    canvasHeight,
    pathAt: (pathAlong, pathAcross, pathSeed, drift, twistRolled) =>
      ribbonAt(pathAlong, pathAcross, pathSeed, drift, twistRolled).position,
    tuning,
  });

  // A pulse multiplies the strand's own brightness: by 1 where there is no
  // pulse, and by pulseGain at the head of a new one. Because it multiplies,
  // a dim far strand gets a dim pulse, and the quad's curves do the rest:
  // the glow's tone curve whitens a bright head, and ink's coverage curve
  // makes it denser ink.
  //
  // This runs per vertex, like everything above, and the pixels between two
  // vertices get a blend of their values. So the head's hard edge and the
  // dashes' ends are softened over one segment of the strand, a few pixels.
  const brightness = ownBrightness.mul(mix(1, tuning.pulseGain, pulse));

  // ---------------------------------------------
  // The strand's color
  // ---------------------------------------------
  // Which stripe the strand is in, from its place across the ribbon
  // (./stripes.ts). `across` is the same at every vertex of a strand, so the
  // strand is one color from end to end, and the drift changes that color
  // over time.
  //
  // The blend between two stripes can land a little outside what a display
  // shows, with a channel below 0, and so can a vivid oklch() color. Light
  // can't be negative, and one negative strand would take light away from
  // the strands it crosses, so each channel is held at 0 or above.
  const color = max(
    stripeColor(across, {
      ...stripes,
      deepShade: tuning.deepShade,
      softness: tuning.stripeSoftness,
    }),
    0,
  );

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
  // each triangle, so no pixel runs the path or the stripes again.
  const energy = strandProfile(strand.distance, varying(widthHere))
    .mul(varying(brightness))
    .mul(tuning.strandEnergy);

  const material = new NodeMaterial();

  material.name = 'RibbonStrands';
  material.vertexNode = strand.position;
  // fragmentNode replaces the material's whole output, so these four numbers
  // land in the texel as they are. Red, green, and blue get the strand's
  // color scaled by its energy: colored light. Alpha gets the energy with
  // no color in it. The quad can't work the energy back out of the rgb,
  // because a dark stripe and a faint strand store the same rgb, and ink
  // mode needs to know how much strand covers a pixel whatever its color.
  material.fragmentNode = vec4(varying(color).mul(energy), energy);
  // Additive blending adds each pixel a strand draws to what is already in
  // the texture, instead of replacing it. Where strands cross, their light
  // sums, channel by channel, which is what makes a knot bright, and a knot
  // of mixed stripes sums to the mix of their colors. three treats a
  // blended material as transparent. Nothing here tests or writes depth:
  // every strand adds its light whichever is in front, the same on both
  // backends (the no-depth gotcha in docs/agents/tsl.md).
  //
  // premultipliedAlpha tells three the rgb is final. Without it, three's
  // additive blend multiplies the rgb by the alpha first, which here would
  // scale the light by the energy a second time. With it, all four channels
  // are added as they are, on both backends.
  material.blending = AdditiveBlending;
  material.premultipliedAlpha = true;
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;

  const mesh = new Mesh(geometry, material);

  // The path runs along x. Turning the mesh about z, the axis that points
  // out of the canvas, tilts the ribbon on screen, counter-clockwise for a
  // positive angle. A mesh's rotation is not a uniform, so it is copied
  // from the angle's uniform before every draw, which keeps an animated
  // angle in step. three takes radians.
  const turnMesh = () => {
    mesh.rotation.z = (shape.angle.value * Math.PI) / 180;
  };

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
  // Four channels of half floats, the mesh pass's default format. A half
  // float holds values past 1, so a knot where twenty strands cross keeps
  // its real sum for the quad to shape. An 8-bit channel would clip at 1.
  const pass = createMeshPass(renderer, { mesh, camera, type: HalfFloatType });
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
    canvasHeight.value = height;
    pass.resize(Math.round(width * pixelRatio), Math.round(height * pixelRatio));
    shaderContext.scheduler.requestRender();
  };

  fit(resize.get());
  const stopFitting = resize.on('change', fit);

  // The output stage draws pre-passes ahead of the scene pass in the same
  // frame, so the quad always reads this frame's strands, and the redraw
  // after a resize draws them at the new size first (the draw-order gotcha
  // in docs/agents/tsl.md).
  const removePrePass = shaderContext.registerPrePass(() => {
    turnMesh();
    pass.render();
  });

  return {
    texture: strandTexture,
    dispose() {
      removePrePass();
      stopFitting();
      release();
    },
  };
}
