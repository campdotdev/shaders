// The Ribbon's pre-pass: everything that draws the strands into a texture
// before the scene draws. It builds the strand mesh, the material that
// places, colors, and lights each strand, and the camera, and hands them to
// a mesh pass (src/runtime/mesh-pass). The Ribbon's quad in ./shader.tsx
// then reads the texture. No React here: shader.tsx owns the lifecycle.
import {
  clamp,
  max,
  mix,
  type ShaderNodeObject,
  smoothstep,
  step,
  uniform,
  varying,
  vec4,
} from 'three/tsl';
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
  getReducedMotionTimeScale,
  ribbonPath,
  strandAttributes,
  strandProfile,
  type TSLNode,
} from '../../engine.js';
import type { ShaderContextValue } from '../../react/context/shader-context.js';
import { FULL_MOTION } from '../../react/hooks/use-intro-clock/use-intro-clock.js';
import type { ResizeSignal, ResizeValue } from '../../react/hooks/use-resize/use-resize.js';
import { createMeshPass } from '../../runtime/mesh-pass/mesh-pass.js';
import { INTRO_SECONDS, INTRO_STAGGER, onCanvasHalfStretch } from './intro.js';
import { createPressOrbs, MAX_ORB_RADIUS } from './press-orbs.js';
import { pulseLight, type PulseSlots } from './pulses.js';
import { stripeColor, type StripeInputs } from './stripes.js';

type TSLValue = ShaderNodeObject<Node>;

// ----------------------------------------------------------------------------
// Constants
// ----------------------------------------------------------------------------

// How much thinner a strand draws at its farthest than level with the
// ribbon's center line, at a depthContrast of 1. 0.5 is half the width. Higher
// makes the far side finer, and strandProfile dims what it can't draw
// thinner.
const FAR_THIN = 0.5;

// The constants from here to INTRO_HEAD_LENGTH are the strands' feel
// constants, set by eye at the defaults gate (SHA-337).

// How much wider and how much brighter a strand draws at its nearest than
// level with the ribbon's center line, at a depthContrast of 1. 0.6 is 60%
// more. Higher makes the ribbon read as more solid, and past about 1 the
// near edge looks like a separate band.
const NEAR_WIDEN = 0.6;
const NEAR_BRIGHTEN = 0.6;

// How much dimmer the dimmest strand is than the brightest, from 0 to 1.
// Each strand's seed picks its place between them. 0 lights every strand
// alike, and higher makes single strands stand out from their neighbors.
const BRIGHTNESS_SPREAD = 0.4;

// How much energy the brightest strand adds at its center line. Energy is
// the Ribbon's word for the summed light before the quad's curves shape it
// (./shader.tsx). Higher brightens every strand and widens the knots'
// burnt-out cores.
const STRAND_ENERGY = 0.3;

// How many times brighter than its own energy a strand is at the head of a
// new pulse. 1 shows no pulse at all.
const PULSE_GAIN = 4;

// How long the soft edge at a strand's tip is while it draws in, in canvas
// heights: the strand fades from full to nothing over this much of its
// length. Higher fades the tip out over a longer stretch. Above 0, because
// smoothstep() has no answer when its two edges are the same number.
const INTRO_SOFTNESS = 0.4;

// How many times brighter than its own energy a strand is at its tip while
// it draws in. The intro's head is that brighter stretch. 1 shows no head
// at all.
const INTRO_HEAD_GAIN = 4;

// How far behind the tip the head's light reaches, in canvas heights: the
// lift falls from all of INTRO_HEAD_GAIN at the tip to none this far back.
// Higher draws a longer bright streak. Above 0, like INTRO_SOFTNESS.
const INTRO_HEAD_LENGTH = 0.15;

// How far the ribbon runs past the longest line across the canvas at each
// end, in units, so no strand's end ever shows.
const OVERHANG = 0.2;

// How much further to the side of the ribbon than its swing and half its
// width the intro counts a strand as drawing, in units. It covers what
// those two leave out: the seed's shift of each strand, the wobble, and
// half a strand's own thickness. Higher starts the intro's front a little
// further off the canvas, and too low would let a strand's first stretch
// show already drawn.
const INTRO_REACH_SPARE = 0.05;

// Where the camera stands on the z axis and how far it sees, in units. An
// orthographic camera draws a point at the same place whatever its depth,
// so these only have to keep the whole ribbon between the camera and its
// far limit.
const CAMERA_DISTANCE = 500;
const CAMERA_REACH = 1000;

// ----------------------------------------------------------------------------
// The pass
// ----------------------------------------------------------------------------

/**
 * A float uniform the shader reads and the CPU reads too, before each draw,
 * so it needs the uniform's value and not just its node.
 */
type LiveUniform = TSLNode & { value: number };

/** The Ribbon's shape props, each a float uniform the shader reads. */
export interface RibbonShape {
  /** How thick one strand is, in CSS pixels. */
  strandWidth: TSLNode;
  /** How wide the ribbon is where it lies flat, in units of the canvas height. */
  width: LiveUniform;
  /** How far the ribbon's center line strays to either side, in units. */
  swing: LiveUniform;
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
  stripes: StripeInputs;
  /** The drift phase that moves the ribbon's waves, as a float node. */
  driftPhase: TSLNode;
  /** How far the twist has rolled along the ribbon, in turn-overs, as a float node. */
  twistPhase: TSLNode;
  /** The live pulses, which ./use-hover-pulses.ts launches (./pulses.ts). */
  pulses: PulseSlots;
  /**
   * How far through its intro the Ribbon is, from 0 to 1, as a float
   * uniform. 1 is the finished ribbon.
   */
  introProgress: TSLNode;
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
  introProgress,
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

  // How far from the ribbon's middle a strand can still be on the canvas,
  // in units along the ribbon (./intro.ts). `measureStretch` below keeps it
  // current. The intro's front travels over this stretch.
  const onCanvasStretch = uniform(1);
  const pressExit = uniform(1);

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
  const widthScale = near.mul(NEAR_WIDEN).sub(far.mul(FAR_THIN)).mul(shape.depthContrast).add(1);
  const widthHere = widthScale.mul(shape.strandWidth);

  // The strand's brightness: up toward the viewer, and down to nothing at
  // the farthest point when depthContrast is 1. oneMinus() flips the far
  // amount, so 0 keeps all the light and 1 keeps none.
  const depthCue = near
    .mul(NEAR_BRIGHTEN)
    .mul(shape.depthContrast)
    .add(1)
    .mul(far.mul(shape.depthContrast).oneMinus());

  // Each strand's own brightness, so single strands stand out where they
  // bunch. The seed is a random number from 0 to 1 that is fixed per
  // strand, and mix() places the strand between the dimmest, 1 minus the
  // spread, and the brightest, 1.
  const ownBrightness = depthCue.mul(mix(1 - BRIGHTNESS_SPREAD, 1, seed));

  // ---------------------------------------------
  // The pulse
  // ---------------------------------------------
  // A cursor sweep lights the strands it crosses. A press sends light
  // both ways on every strand. pulseLight is how much this vertex shows, from
  // 0 to 1: the brightest of the live pulses (./pulses.ts).
  const pulse = pulseLight({
    slots: pulses,
    along,
    across,
    seed,
    ribbonLength,
    pressExit,
    canvasHeight,
    pathAt: (pathAlong, pathAcross, pathSeed, drift, twistRolled) =>
      ribbonAt(pathAlong, pathAcross, pathSeed, drift, twistRolled).position,
  });

  // A pulse multiplies the strand's own brightness: by 1 where there is no
  // pulse, and by PULSE_GAIN at the head of a new one. Because it multiplies,
  // a dim far strand gets a dim pulse, and the quad's curves do the rest:
  // the glow's tone curve whitens a bright head, and ink's coverage curve
  // makes it denser ink. pulseLift is that multiplier. The intro below has
  // a lift of its own, and the brightness takes the larger of the two.
  //
  // This runs per vertex, like everything above, and the pixels between two
  // vertices get a blend of their values. So the head's hard edge and the
  // dashes' ends are softened over one segment of the strand, a few pixels.
  const pulseLift = mix(1, PULSE_GAIN, pulse);

  // ---------------------------------------------
  // The intro
  // ---------------------------------------------
  // When the Ribbon first appears, each strand draws in along its length
  // behind a bright head (ADR 0007). The mesh keeps its full shape the
  // whole time. The intro only works out two numbers per vertex and
  // multiplies the brightness by them. The mask says whether the strand has
  // drawn this far yet: 1 where it has, 0 where it hasn't, and a vertex
  // with no brightness adds no light to the texture. The head says how
  // close behind the strand's tip the vertex is, and brightens it.
  //
  // introProgress runs 0 to 1 over the intro on the CPU (useIntroClock in
  // ./shader.tsx). Below full motion the intro never plays, and the clock
  // lands it on its first tick. That tick comes after the first frame, so
  // the shader holds the finished ribbon on its own until then. fullMotion
  // is 1 at a time scale of 1 and 0 at any lower one. oneMinus() flips it,
  // and max() then lifts the progress to 1 whenever motion is not full.
  const fullMotion = step(FULL_MOTION, getReducedMotionTimeScale());
  const progress = max(introProgress, fullMotion.oneMinus());

  // Each strand runs the intro on its own schedule. The whole intro lasts
  // INTRO_SECONDS + INTRO_STAGGER, so progress times that is the seconds
  // since it began. The strand's seed, its fixed random number from 0 to
  // 1, picks how long the strand waits before it starts: none of
  // INTRO_STAGGER up to all of it. Taking the wait off and dividing by
  // INTRO_SECONDS, the time one strand's travel takes, gives the strand's
  // own progress. clamp() holds it at 0 while the strand waits and at 1
  // once it has finished, so the strand with a seed of 0 finishes
  // INTRO_STAGGER early and the one with a seed of 1 finishes as the intro
  // lands.
  const elapsed = progress.mul(INTRO_SECONDS + INTRO_STAGGER);
  const strandProgress = clamp(elapsed.sub(seed.mul(INTRO_STAGGER)).div(INTRO_SECONDS), 0, 1);

  // How far along the ribbon this vertex is, in units, with 0 at the
  // middle: ribbonPath measures it the same way. `along` 0 gives minus half
  // the length, and 1 gives plus half.
  const distance = along.sub(0.5).mul(ribbonLength);

  // The front: the point this strand has drawn up to, measured like
  // `distance`. mix() runs it from minus onCanvasStretch, where the ribbon
  // comes onto the canvas, to plus onCanvasStretch, where it leaves, and
  // on by the length of the soft edge and of the head, both in units. So when the strand
  // finishes, the edge and the head have both left the canvas, and the
  // head left at full speed. The front moves at a steady speed, because
  // the clock does.
  const front = mix(
    onCanvasStretch.negate(),
    onCanvasStretch.add(INTRO_SOFTNESS + INTRO_HEAD_LENGTH),
    strandProgress,
  );

  // The tip: where the strand reaches its full brightness, INTRO_SOFTNESS
  // units behind the front. The soft edge runs from the tip forward to the
  // front, and the head's light trails back from it.
  const tip = front.sub(INTRO_SOFTNESS);

  // The mask: 1 behind the front and 0 ahead of it, with a soft edge
  // between. smoothstep(a, b, x) is 0 while x is under a, 1 once it is
  // past b, and an S-shaped ramp between the two. Here it rises from the
  // tip to the front, and oneMinus() flips it: the strand is at full
  // brightness up to the tip and fades to nothing at the front itself.
  //
  // step(edge, x) is 0 while x is under the edge and 1 from the edge up,
  // so the step() here is 1 only once the whole intro has landed, and
  // max() then makes every vertex 1. The ribbon runs past the stretch the
  // front covers, and without this a vertex out there would stay dark for
  // good, and a later `angle` or `swing` change could bring it onto the
  // canvas. With it, a landed ribbon is the ribbon with the intro off.
  const drawnAt = (at: TSLValue) => max(smoothstep(tip, front, at).oneMinus(), step(1, progress));
  const drawn = drawnAt(distance);

  // The head: how much of the head's light this vertex shows, from 0 to 1.
  // The same smoothstep() shape, unflipped: 0 further than INTRO_HEAD_LENGTH
  // behind the tip, rising to 1 at the tip, and 1 from there forward. So
  // the head is at its brightest at the tip, trails off behind it, and the
  // soft edge in front of the tip is the head's own light fading out. With
  // the head at 1 right at the front instead, the mask would hide it: the
  // mask is 0 there.
  //
  // The second factor turns the head off once this strand has finished.
  // step() is 1 from a strand progress of 1, and oneMinus() makes that 0.
  // By then the head is past the canvas's edge, so nothing visible
  // changes, but a vertex out there would otherwise keep its head for
  // good, the same trouble the mask's max() above heads off.
  //
  // The max() adds the mask's own test, that the whole intro has landed.
  // The strand's progress comes out of a division, which can leave the
  // last strand a rounding error short of 1 when the intro lands.
  const finished = max(step(1, strandProgress), step(1, progress));
  const head = smoothstep(tip.sub(INTRO_HEAD_LENGTH), tip, distance).mul(finished.oneMinus());

  // The head lifts brightness the way a pulse does: by 1 where there is no
  // head, up to INTRO_HEAD_GAIN at the tip. There is no branch on `mode`.
  // The glow's tone curve whitens a head, and ink draws it as denser ink.
  const headLift = mix(1, INTRO_HEAD_GAIN, head);

  // Where a pulse meets a head, max() takes the larger of the two lifts.
  // Multiplying them would give up to PULSE_GAIN x INTRO_HEAD_GAIN, which
  // burns the overlap out to white.
  //
  // The mask multiplies last, so a pulse lights only the part of a strand
  // that has drawn in.
  const brightness = ownBrightness.mul(max(pulseLift, headLift)).mul(drawn);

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
  const color = max(stripeColor(across, stripes), 0);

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
    .mul(STRAND_ENERGY);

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

  // The canvas's width over its height, which `fit` below keeps current.
  let canvasAspect = 1;

  // The orbs inherit the ribbon's rotation. Their geometry carries the
  // same seed and stripe position, so they can also share the intro mask
  // and strand color. Three compiles a material on its first visible
  // draw. Draw the empty mesh once when presses turn on so the first
  // press never has to compile it. With no live slots all squares have
  // zero area. Skip the mesh on subsequent idle frames.
  let orbs: ReturnType<typeof createPressOrbs> | undefined;
  const updateOrbs = () => {
    if (!pulses.pressEnabled || (orbs && !pulses.hasLivePress())) {
      if (orbs) orbs.visible = false;

      return;
    }

    // Project the farthest canvas corner onto the ribbon's axis. Beyond
    // that point even a strand at the outside of a bend is off screen.
    // The halo needs another radius, converted from pixels to canvas heights.
    const angle = mesh.rotation.z;
    const corner = (canvasAspect * Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle))) / 2;

    pressExit.value = corner + MAX_ORB_RADIUS / canvasHeight.value;

    if (!orbs) {
      orbs = createPressOrbs({
        strands: geometry,
        strandCount,
        sampleCount,
        pulses,
        ribbonLength,
        pressExit,
        canvasHeight,
        seed,
        color,
        positionAt: (at) => ribbonAt(at, across, seed).position,
        drawnAt,
      });
      mesh.add(orbs);
    }
    orbs.visible = true;
  };

  // The path runs along x. Turning the mesh about z, the axis that points
  // out of the canvas, tilts the ribbon on screen, counter-clockwise for a
  // positive angle. A mesh's rotation is not a uniform, so it is copied
  // from the angle's uniform before every draw, which keeps an animated
  // angle in step. three takes radians.
  const turnMesh = () => {
    mesh.rotation.z = (shape.angle.value * Math.PI) / 180;
  };

  // Work out how much of the ribbon is on the canvas, for the intro's
  // front (./intro.ts). The answer depends on `angle`, `swing`, and
  // `width`, and any of the three can be animated, so it is worked out
  // from their uniforms before every draw, like the mesh's turn. The
  // stretch can't be longer than the ribbon.
  const measureStretch = () => {
    onCanvasStretch.value = Math.min(
      onCanvasHalfStretch({
        aspect: canvasAspect,
        angle: shape.angle.value,
        reach: shape.swing.value + shape.width.value / 2 + INTRO_REACH_SPARE,
      }),
      ribbonLength.value / 2,
    );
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
    orbs?.geometry.dispose();
    try {
      orbs?.material.dispose();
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

    canvasAspect = aspect;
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
    measureStretch();
    updateOrbs();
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
