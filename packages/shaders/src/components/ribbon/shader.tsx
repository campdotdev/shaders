'use client';

// The Ribbon's lifecycle and its one quad. The strands are a mesh, drawn in
// a pre-pass into a texture of their own (./strands.ts). This file mounts
// that pass and the full-canvas quad that reads the texture, shapes the
// summed energy into colored light, and adds it to the scene. The scene
// pass still holds one quad per Source (ADR 0008).
import { useEffect, useRef } from 'react';

import { exp, texture, uv, vec3, vec4 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { parseColor } from '../shared/color.js';
import { createStrandPass } from './strands.js';
import { DEFAULT_SAMPLE_COUNT, type RibbonTuning, useRibbonTuning } from './tuning.js';

// How fast the ribbon's waves drift at a `speed` of 1, as a multiple of
// clock time. ribbonPath's waves each travel about a radian per unit of
// time, which at clock speed reshapes the ribbon every few seconds. At 0.15
// a glance sees a still ribbon and ten seconds of watching sees it change.
// Higher makes a `speed` of 1 livelier.
const DRIFT_PACE = 0.15;

// The ribbon's color, a violet near hue 295. SHA-334 turns it into props.
// parseColor gives linear rgb, and an oklch() color can land a little
// outside sRGB with a channel below 0, which the tone curve below can't
// take, so each channel is held at 0 or above.
const RIBBON_COLOR = parseColor('oklch(0.62 0.24 295)').map((channel) => Math.max(channel, 0));

/** Whether a rate is a literal 0. An animation signal might move later, so it never counts. */
const isStill = (rate: AnimatableProp<number>) => typeof rate === 'number' && rate === 0;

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
  /** TEMPORARY (build-phase tuning only). Removed at the defaults gate. */
  tuning?: RibbonTuning;
}

export function RibbonShader({
  strandCount,
  strandWidth,
  width,
  swing,
  wavelength,
  angle,
  twist,
  curl,
  speed,
  twistRoll,
  depthContrast,
  tuning,
}: RibbonShaderProps) {
  const shaderContext = useShaderContext();

  // With both rates at a literal 0, nothing on screen ever changes. Telling
  // the scene lets its frame scheduler park instead of redrawing the same
  // ribbon. A prop change still asks for a frame of its own.
  useStaticSceneHint(isStill(speed) && isStill(twistRoll));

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

  // Each rate is integrated on the CPU into a phase uniform (rate x delta
  // per frame), so a change of rate speeds the ribbon up from where it is
  // instead of jumping it. Both follow the engine's reduced-motion time
  // scale.
  const driftPhase = useAnimatableSpeed(speed);
  const twistPhase = useAnimatableSpeed(twistRoll);

  // TEMPORARY: the feel constants as uniforms, and the one that isn't.
  const tuningUniforms = useRibbonTuning(tuning);
  const sampleCount = tuning?.sampleCount ?? DEFAULT_SAMPLE_COUNT;

  // The canvas size, which sizes the strands' texture and their camera.
  const resize = useResize();

  // ---------------------------------------------
  // Mount the quad
  // ---------------------------------------------
  // The quad is mounted once and kept across strand rebuilds. three draws
  // transparent meshes in the order they were created when nothing else
  // separates them, and the Ribbon's quad is transparent. A rebuild that made
  // a new quad would draw the Ribbon after a Source later in the JSX, such as
  // Aurora, and cover it. The quad stays hidden until the effect below,
  // which runs right after this one in the same commit, hands it a material.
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

  // ---------------------------------------------
  // Mount the pre-pass and the quad's material
  // ---------------------------------------------
  // Runs once per mount, and again only when the strand count or the sample
  // count changes, because they set how many vertices the strand mesh holds.
  // Everything else flows through uniforms. The pass and the material are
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
      // Scaling the phase makes a `speed` of 1 drift at DRIFT_PACE.
      driftPhase: driftPhase.mul(DRIFT_PACE),
      twistPhase,
      tuning: tuningUniforms,
    });

    if (strands === null) return;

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
    // gotcha in docs/agents/tsl.md). `.r` is the one channel the texture
    // holds: the summed energy.
    const energy = texture(strands.texture, uv().flipY()).r;

    // ---------------------------------------------
    // The tone curve
    // ---------------------------------------------
    // Energy has no upper limit: a knot can sum to 10 or more. The tone
    // curve squeezes it into 0..peak:
    //
    //   light = peak x (1 - exp(-energy x exposure x color))
    //
    // exp(-x) is 1 at x = 0 and falls toward 0 as x grows, so the light is 0
    // with no energy, rises almost in a straight line while the energy is
    // small, and levels off at peak. It can never pass peak, so a knot
    // doesn't clip to a flat blob the way the raw sum did.
    //
    // The color goes inside the exponent, which runs the curve once per
    // channel, each at its own rate. A lone strand has little energy, where
    // the curve is still a straight line, so its light is the energy times
    // the color: violet. In a knot every channel has leveled off at peak,
    // the weak ones later than the strong ones, so the knot burns out
    // through lavender to white.
    //
    // exposure and peak are feel constants, described in ./tuning.ts.
    const rate = vec3(...RIBBON_COLOR).mul(tuningUniforms.exposure);
    const light = exp(energy.negate().mul(rate)).oneMinus().mul(tuningUniforms.peak);

    const material = new MeshBasicNodeMaterial();

    // ---------------------------------------------
    // Emit light over whatever is beneath
    // ---------------------------------------------
    // Alpha says how much of what is beneath a pixel it covers. The Ribbon
    // is light, which covers nothing, so its alpha is 0. With
    // premultipliedAlpha set, three blends a pixel as
    //
    //   result = color + beneath x (1 - alpha)
    //
    // which at alpha 0 is color + beneath: the light adds to the Source
    // under the Ribbon in the stack, or to the page behind the canvas.
    // Without the flag three would multiply the color by the alpha first,
    // and at 0 nothing would draw (the premultiplied-alpha gotcha in
    // docs/agents/tsl.md).
    material.transparent = true;
    material.premultipliedAlpha = true;
    material.colorNode = vec4(light, 0);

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
    resize,
    strandCount,
    sampleCount,
    strandWidthUniform,
    widthUniform,
    swingUniform,
    wavelengthUniform,
    angleUniform,
    twistUniform,
    curlUniform,
    depthContrastUniform,
    driftPhase,
    twistPhase,
    tuningUniforms,
  ]);

  return null;
}
