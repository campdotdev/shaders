'use client';

// The Ribbon's lifecycle and its one quad. The strands are a mesh, drawn in
// a pre-pass into a texture of their own (./strands.ts). This file mounts
// that pass and the full-canvas quad that reads the texture and turns the
// summed colored light into light for glow or into ink. The scene pass
// still holds one quad per Source (ADR 0008).
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { exp, max, texture, uniform, uv, vec4 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, type Texture, Vector3 } from 'three/webgpu';

import type { SchedulerTick } from '../../engine.js';
import { linearSrgbToOklab } from '../../primitives/color-space/cpu-convert.js';
import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { parseColor } from '../shared/color.js';
import { createPulseSlots, HOVER_PULSE, toRibbonSpace } from './pulses.js';
import { createStrandPass } from './strands.js';
import {
  DEFAULT_SAMPLE_COUNT,
  type RibbonTuning,
  type RibbonTuningUniforms,
  useRibbonTuning,
} from './tuning.js';
import { useHoverPulses } from './use-hover-pulses.js';

// How fast the ribbon's waves drift at a `speed` of 1, as a multiple of
// clock time. ribbonPath's waves each travel about a radian per unit of
// time, which at clock speed reshapes the ribbon every few seconds. At 0.15
// a glance sees a still ribbon and ten seconds of watching sees it change.
// Higher makes a `speed` of 1 livelier.
const DRIFT_PACE = 0.15;

// How fast the stripes move at a `stripeDrift` of 1, in repeats of the
// three-stripe palette per second. At 0.08 the pattern moves one repeat
// every 12.5 seconds, so at a `stripeCount` of 2 a stripe takes 25 seconds
// to go from the first strand to the last: slow enough to miss at a
// glance, like the waves' drift. Higher makes a `stripeDrift` of 1
// livelier.
const STRIPE_PACE = 0.08;

// TEMPORARY: how long the test pulse rests before it launches again, in
// seconds, so each launch reads as one pulse. Removed with the test pulse.
const TEST_PULSE_REST = 0.5;

/** Whether a rate is a literal 0. An animation signal might move later, so it never counts. */
const isStill = (rate: AnimatableProp<number>) => typeof rate === 'number' && rate === 0;

/** How the Ribbon draws: as light, or as ink. */
export type RibbonMode = 'glow' | 'ink';

// ----------------------------------------------------------------------------
// The palette
// ----------------------------------------------------------------------------

/**
 * The Ribbon's two colors as uniforms, kept in step with the `colors` prop.
 * A uniform is a value the shader reads that JS can change without a
 * rebuild, so a new color recompiles nothing.
 */
function useRibbonPalette(colors: readonly [string, string]) {
  const shaderContext = useShaderContext();

  // Each color is a vec3 uniform made once. A color is three numbers, and
  // the stripes blend in OKLab (./stripes.ts), so the uniforms hold OKLab
  // and the shader skips that conversion on every vertex.
  const palette = useMemo(
    () => ({ first: uniform(new Vector3()), second: uniform(new Vector3()) }),
    [],
  );

  // Copy the colors into the uniforms. The array is new on every render,
  // so the effect keys on its two strings instead (the array-props gotcha
  // in docs/agents/tsl.md). parseColor reads a string into linear rgb, the
  // amounts of light, and linearSrgbToOklab turns that into OKLab. The
  // write asks for a frame, because a parked scene repaints nothing on its
  // own (the bare-uniform-write gotcha, same file).
  const [firstColor, secondColor] = colors;

  useEffect(() => {
    palette.first.value.set(...linearSrgbToOklab(...parseColor(firstColor)));
    palette.second.value.set(...linearSrgbToOklab(...parseColor(secondColor)));
    shaderContext?.scheduler.requestRender();
  }, [shaderContext, palette, firstColor, secondColor]);

  return palette;
}

// ----------------------------------------------------------------------------
// The quad
// ----------------------------------------------------------------------------

/**
 * Mount the Ribbon's full-canvas quad in the scene, hidden and without a
 * material, and return a ref to it. The ref is null outside a ShaderScene.
 *
 * The quad is mounted once and kept across strand rebuilds. three draws
 * transparent meshes in the order they were created when nothing else
 * separates them, and the Ribbon's quad is transparent. A rebuild that made
 * a new quad would draw the Ribbon after a Source later in the JSX, such as
 * Aurora, and cover it.
 */
function useRibbonQuad() {
  const shaderContext = useShaderContext();
  const meshRef = useRef<Mesh | null>(null);

  useEffect(() => {
    if (!shaderContext) return;

    const mesh = new Mesh(new PlaneGeometry(2, 2));

    mesh.visible = false;
    meshRef.current = mesh;
    shaderContext.scene.add(mesh);

    return () => {
      meshRef.current = null;
      shaderContext.scene.remove(mesh);
      mesh.geometry.dispose();
    };
  }, [shaderContext]);

  return meshRef;
}

// ----------------------------------------------------------------------------
// The quad's material
// ----------------------------------------------------------------------------

/**
 * Build the material for the Ribbon's quad: read the strands' texture and
 * turn it into light for glow or into ink. The caller disposes it.
 */
function createQuadMaterial(
  mode: RibbonMode,
  strandTexture: Texture,
  tuning: RibbonTuningUniforms,
): MeshBasicNodeMaterial {
  // One quad that covers the canvas. uv() is the pixel's 0..1 position on
  // it, and the strands' texture is the canvas's size, so each pixel reads
  // the texel the strands drew at that same spot.
  //
  // flipY() turns the coordinate upside down first. uv() counts y up from
  // the bottom of the quad, and three reads a texture that was drawn into
  // with y counted down from the top, on both backends. Without the flip
  // the ribbon draws mirrored top to bottom, and tilts the wrong way.
  //
  // The coordinate goes in when the node is built (the texture-matrix
  // gotcha in docs/agents/tsl.md). The texel holds four sums over every
  // strand that crosses the pixel: `.rgb` is their colored light, each
  // strand's color times its energy, and `.a` is their energy alone.
  // max() holds each at 0 or above for the curves below.
  const texel = texture(strandTexture, uv().flipY());
  const summed = max(texel.rgb, 0);
  const energy = max(texel.a, 0);

  const material = new MeshBasicNodeMaterial();

  // Both modes write premultiplied color: rgb that already counts the
  // alpha. Alpha says how much of what is beneath a pixel it covers, and
  // with premultipliedAlpha set, three blends a pixel as
  //
  //   result = color + beneath x (1 - alpha)
  //
  // Without the flag three would multiply the color by the alpha once
  // more (the premultiplied-alpha gotcha in docs/agents/tsl.md).
  material.transparent = true;
  material.premultipliedAlpha = true;

  if (mode === 'glow') {
    // ---------------------------------------------
    // Glow: the tone curve
    // ---------------------------------------------
    // The sum has no upper limit: a knot can reach 10 or more. The tone
    // curve squeezes it into 0..peak:
    //
    //   light = peak x (1 - exp(-summed x exposure))
    //
    // exp(-x) is 1 at x = 0 and falls toward 0 as x grows, so the light
    // is 0 with nothing summed, rises almost in a straight line while the
    // sum is small, and levels off at peak. It can never pass peak, so a
    // knot doesn't clip to a flat blob the way the raw sum would.
    //
    // The sum is a color, so the curve runs once per channel, each on its
    // own amount. A lone strand sums to little, where the curve is still
    // a straight line, so its light is its own stripe's color. In a knot
    // every channel has leveled off at peak, the weak ones later than the
    // strong ones, so the knot burns out through a pale tint to white.
    //
    // exposure and peak are feel constants, described in ./tuning.ts.
    const light = exp(summed.negate().mul(tuning.exposure)).oneMinus().mul(tuning.peak);

    // Light covers nothing, so its alpha is 0, and the blend above comes
    // to color + beneath: the light adds to the Source under the Ribbon
    // in the stack, or to the page behind the canvas.
    material.colorNode = vec4(light, 0);
  } else {
    // ---------------------------------------------
    // Ink: coverage
    // ---------------------------------------------
    // Ink hides what is beneath it, where light adds to it. Over a light
    // Source added light has nowhere to go, since white plus anything is
    // still white, but ink shows. So the energy becomes coverage, the
    // share of the pixel the ink hides, from 0 to 1:
    //
    //   coverage = 1 - exp(-energy x inkDensity)
    //
    // The same curve as the glow's, for the same reason: energy has no
    // upper limit and coverage must stop at 1. A lone strand covers part
    // of its pixels, and a knot levels off at solid ink. It is also how
    // real layers of ink stack: each one hides the same share of what
    // still shows through. inkDensity is a feel constant, described in
    // ./tuning.ts.
    const coverage = exp(energy.negate().mul(tuning.inkDensity)).oneMinus();

    // The ink's color. `summed` is color times energy, added up, so
    // dividing by the energy, added up, takes the energy back out: what
    // is left is the average color of the strands on this pixel, each
    // counted by how much energy it brought. A knot of mixed stripes is
    // their mix, and it stays a color. It never burns to white, because
    // ink has no light of its own to pile up.
    //
    // Where no strand drew, both sums are 0 and the division would be 0
    // by 0. max() keeps the bottom a hair above 0, and the top is 0
    // there, so the answer is 0 and the pixel stays empty.
    const inkColor = summed.div(max(energy, 0.0001));

    // Premultiplied: the color times its coverage, and the coverage. The
    // blend above then comes to ink x coverage + beneath x (1 - coverage),
    // a plain mix from what is beneath toward the ink.
    material.colorNode = vec4(inkColor.mul(coverage), coverage);
  }

  return material;
}

export interface RibbonShaderProps {
  /** How many strands the ribbon has, a whole number above 0. */
  strandCount: number;
  /**
   * How thick one strand is, in CSS pixels, from edge to edge. Its bright
   * core is about 40% of that. Accepts a static value or an animation
   * signal.
   */
  strandWidth: AnimatableProp<number>;
  /**
   * The ribbon's two colors. Stripes of the first color, the second, and a
   * deep shade of the first repeat across the strands. Accepts hex,
   * `oklch()`, or `oklab()` strings.
   */
  colors: readonly [string, string];
  /**
   * How many times the three stripes repeat across the ribbon's width. 0
   * draws every strand in the first color, and a part of a repeat is
   * allowed. Accepts a static value or an animation signal.
   */
  stripeCount: AnimatableProp<number>;
  /**
   * How fast the stripes drift sideways across the strands. 0 holds them
   * still, and a negative drift sends them the other way. Accepts a static
   * value or an animation signal.
   */
  stripeDrift: AnimatableProp<number>;
  /**
   * How the ribbon draws over what is beneath it. `'glow'` adds its colors
   * as light, for a dark Source or page, and its knots burn out to white.
   * `'ink'` lays its colors over what is beneath, for a light one, and its
   * knots fill in solid. A change rebuilds the material.
   */
  mode: RibbonMode;
  /**
   * How wide the ribbon is where it lies flat, from its first strand to its
   * last, in units of the canvas height. Accepts a static value or an
   * animation signal.
   */
  width: AnimatableProp<number>;
  /**
   * How far the ribbon's center line strays to either side at most, in
   * units of the canvas height. 0 runs it straight. Accepts a static value
   * or an animation signal.
   */
  swing: AnimatableProp<number>;
  /**
   * The length of the ribbon's longest wave, in units of the canvas height,
   * above 0. Shorter packs more bends into the canvas. Accepts a static
   * value or an animation signal.
   */
  wavelength: AnimatableProp<number>;
  /**
   * How far the ribbon is turned on the canvas, in degrees,
   * counter-clockwise. 0 runs it level and 90 runs it upright. Accepts a
   * static value or an animation signal.
   */
  angle: AnimatableProp<number>;
  /**
   * How many times the ribbon turns over per unit of its length, where a
   * unit is the canvas height. Each turn-over is half a turn and makes one
   * knot. 0 leaves the ribbon flat, and a negative twist turns it the other
   * way. Accepts a static value or an animation signal.
   */
  twist: AnimatableProp<number>;
  /**
   * The bend across the ribbon's width, from 0 to 1. 0 is flat, and 1 is a
   * shallow trough whose edges rise a quarter of the ribbon's width.
   * Accepts a static value or an animation signal.
   */
  curl: AnimatableProp<number>;
  /**
   * How fast the ribbon's waves drift and change shape. 0 holds them still,
   * and a negative speed runs them backward. Accepts a static value or an
   * animation signal.
   */
  speed: AnimatableProp<number>;
  /**
   * How fast the twist rolls along the ribbon, in turn-overs per second,
   * which carries the knots with it. 0 holds the knots in place, and a
   * negative roll sends them the other way. Accepts a static value or an
   * animation signal.
   */
  twistRoll: AnimatableProp<number>;
  /**
   * How different the near and far sides look, from 0 to 1. 0 draws every
   * strand alike, with no depth cue. Higher widens and brightens strands on
   * the near side and thins and dims strands on the far side, and at 1 the
   * farthest strand vanishes. Accepts a static value or an animation signal.
   */
  depthContrast: AnimatableProp<number>;
  /**
   * Whether a cursor that sweeps across the ribbon sends a pulse of light
   * along the strands it crossed. A stroke that code or a scrolling finger
   * draws counts as the cursor. With it off, the ribbon never reads the
   * cursor.
   */
  hoverPulse: boolean;
  /** TEMPORARY (build-phase tuning only). Removed at the defaults gate. */
  tuning?: RibbonTuning;
}

export function RibbonShader({
  strandCount,
  strandWidth,
  colors,
  stripeCount,
  stripeDrift,
  mode,
  width,
  swing,
  wavelength,
  angle,
  twist,
  curl,
  speed,
  twistRoll,
  depthContrast,
  hoverPulse,
  tuning,
}: RibbonShaderProps) {
  const shaderContext = useShaderContext();

  // With all three rates at a literal 0, nothing on screen ever changes.
  // Telling the scene lets its frame scheduler park instead of redrawing
  // the same ribbon. A prop change still asks for a frame of its own.
  // A hover pulse moves too, and casts a vote of its own while one is
  // alive (./use-hover-pulses.ts).
  //
  // TEMPORARY: the test pulse moves too, so the scene keeps drawing while
  // it is on.
  const pulseTestOn = (tuning?.pulseTest ?? 0) > 0;

  useStaticSceneHint([speed, twistRoll, stripeDrift].every(isStill) && !pulseTestOn);

  // The shape props, each as a uniform: a value the shader reads that JS
  // can change without a rebuild. A slider drag or an animation signal
  // writes the uniform and nothing recompiles.
  const strandWidthUniform = useAnimatableUniform<number>(strandWidth);
  const widthUniform = useAnimatableUniform<number>(width);
  const swingUniform = useAnimatableUniform<number>(swing);
  const wavelengthUniform = useAnimatableUniform<number>(wavelength);
  const angleUniform = useAnimatableUniform<number>(angle);
  const twistUniform = useAnimatableUniform<number>(twist);
  const curlUniform = useAnimatableUniform<number>(curl);
  const depthContrastUniform = useAnimatableUniform<number>(depthContrast);
  const stripeCountUniform = useAnimatableUniform<number>(stripeCount);

  const palette = useRibbonPalette(colors);

  // Each rate is integrated on the CPU into a phase uniform (rate x delta
  // per frame), so a change of rate speeds the ribbon up from where it is
  // instead of jumping it. All three follow the engine's reduced-motion
  // time scale.
  const driftPhase = useAnimatableSpeed(speed);
  const twistPhase = useAnimatableSpeed(twistRoll);
  const stripePhase = useAnimatableSpeed(stripeDrift);

  // TEMPORARY: the feel constants as uniforms, and the one that isn't.
  const tuningUniforms = useRibbonTuning(tuning);
  const sampleCount = tuning?.sampleCount ?? DEFAULT_SAMPLE_COUNT;

  // The live pulses and their clock (./pulses.ts). Made once: the strands'
  // material captures the uniforms inside when it compiles.
  const pulses = useMemo(() => createPulseSlots(), []);

  // The ribbon's two phases right now, as the strand pass hands them to
  // ribbonPath: the drift phase scaled by DRIFT_PACE, and the twist phase.
  // A launch records them, so the shader can work out what shape the ribbon
  // was in at that moment and which strands were near the launch point.
  const phasesNow = useCallback(
    () => ({ driftPhase: driftPhase.value * DRIFT_PACE, twistPhase: twistPhase.value }),
    [driftPhase, twistPhase],
  );

  // ---------------------------------------------
  // The pulse clock, and the test pulse
  // ---------------------------------------------
  // Each frame, add the time since the last frame to the pulse clock. The
  // scheduler stops ticking while the scene is paused, so the clock stops
  // with it. It counts real time and not the reduced-motion time scale, so
  // a pulse lasts as long under reduced motion as without it. The client
  // runs in the `prepare` stage, before the frame draws, so the frame draws
  // the clock this tick leaves (the draw-order gotcha in
  // docs/agents/tsl.md).
  //
  // TEMPORARY: while the test pulse is on, launch a pulse at the tuning
  // rig's point each time the last one has had its whole life and a rest.
  // The rig's point is in canvas heights from the canvas's center.
  // toRibbonSpace turns it into the ribbon's own space.
  useEffect(() => {
    const scheduler = shaderContext?.scheduler;

    if (!scheduler) return undefined;

    let lastTestLaunch = Number.NEGATIVE_INFINITY;

    const advance = ({ delta }: SchedulerTick) => {
      pulses.clock.value += delta;

      if (tuningUniforms.pulseTest.value <= 0) return;

      const wait =
        tuningUniforms.pulseLife.value + tuningUniforms.pulseStagger.value + TEST_PULSE_REST;

      if (pulses.clock.value - lastTestLaunch < wait) return;

      const [x, y] = toRibbonSpace(
        tuningUniforms.pulseLaunchX.value,
        tuningUniforms.pulseLaunchY.value,
        angleUniform.value,
      );

      pulses.launch({
        x,
        y,
        fromX: x,
        fromY: y,
        kind: HOVER_PULSE,
        ...phasesNow(),
      });
      lastTestLaunch = pulses.clock.value;
    };

    scheduler.add(advance, 'prepare');

    return () => {
      scheduler.remove(advance);
    };
  }, [shaderContext, pulses, tuningUniforms, angleUniform, phasesNow]);

  // The canvas size, which sizes the strands' texture and their camera.
  const resize = useResize();

  // Launch a hover pulse where a cursor stroke crosses the ribbon, while
  // `hoverPulse` is on.
  useHoverPulses({
    enabled: hoverPulse,
    pulses,
    resize,
    angle: angleUniform,
    swing: swingUniform,
    width: widthUniform,
    phasesNow,
    tuning: tuningUniforms,
  });

  // The quad, mounted once and kept across strand rebuilds. It stays hidden
  // until the effect below, which runs right after the hook's own in the
  // same commit, hands it a material.
  const meshRef = useRibbonQuad();

  // ---------------------------------------------
  // Mount the pre-pass and the quad's material
  // ---------------------------------------------
  // Runs once per mount, and again only when the strand count, the sample
  // count, or the mode changes. The counts set how many vertices the strand
  // mesh holds, and the mode picks which math the quad's material is built
  // from. Everything else flows through uniforms. The pass and the material are
  // created and disposed here together, so a Strict Mode remount builds
  // fresh ones (the Strict Mode gotcha in docs/agents/tsl.md).
  useEffect(() => {
    const mesh = meshRef.current;

    // Outside a ShaderScene there is no renderer to draw the strands with.
    if (!shaderContext || !mesh) return;

    const strands = createStrandPass({
      shaderContext,
      resize,
      strandCount,
      sampleCount,
      shape: {
        strandWidth: strandWidthUniform,
        width: widthUniform,
        swing: swingUniform,
        wavelength: wavelengthUniform,
        angle: angleUniform,
        twist: twistUniform,
        curl: curlUniform,
        depthContrast: depthContrastUniform,
      },
      stripes: {
        first: palette.first,
        second: palette.second,
        stripeCount: stripeCountUniform,
        // Scaling the phase makes a `stripeDrift` of 1 move at STRIPE_PACE.
        drift: stripePhase.mul(STRIPE_PACE),
      },
      // Scaling the phase makes a `speed` of 1 drift at DRIFT_PACE.
      driftPhase: driftPhase.mul(DRIFT_PACE),
      twistPhase,
      pulses,
      tuning: tuningUniforms,
    });

    if (strands === null) return;

    const material = createQuadMaterial(mode, strands.texture, tuningUniforms);

    mesh.material = material;
    mesh.visible = true;

    return () => {
      mesh.visible = false;
      try {
        material.dispose();
      } catch {
        // The renderer is already gone: ShaderScene disposes it before its
        // children's cleanups run, and a material it drew then throws here.
      }
      strands.dispose();
    };
  }, [
    shaderContext,
    meshRef,
    resize,
    strandCount,
    sampleCount,
    mode,
    strandWidthUniform,
    widthUniform,
    swingUniform,
    wavelengthUniform,
    angleUniform,
    twistUniform,
    curlUniform,
    depthContrastUniform,
    stripeCountUniform,
    palette,
    driftPhase,
    twistPhase,
    stripePhase,
    pulses,
    tuningUniforms,
  ]);

  return null;
}
