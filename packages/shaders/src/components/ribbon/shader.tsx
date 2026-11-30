'use client';

// The Ribbon's lifecycle and its one quad. The strands are a mesh, drawn in
// a pre-pass into a texture of their own (./strands.ts). This file mounts
// that pass and the full-canvas quad that reads the texture, shapes the
// summed energy into colored light, and adds it to the scene. The scene
// pass still holds one quad per Source (ADR 0008).
import { useEffect } from 'react';

import { exp, texture, uv, vec3, vec4 } from 'three/tsl';
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry } from 'three/webgpu';

import type { AnimatableProp } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { parseColor } from '../shared/color.js';
import { createStrandPass } from './strands.js';

// How fast the ribbon's waves drift, as a multiple of clock time, and how
// fast its twist rolls along it, in turn-overs per second. These become
// props at a later gate of SHA-333.
const SPEED = 0.15;
const TWIST_ROLL = 0.05;

// The ribbon's color, a violet near hue 295. SHA-334 turns it into props.
// parseColor gives linear rgb, and an oklch() color can land a little
// outside sRGB with a channel below 0, which the tone curve below can't
// take, so each channel is held at 0 or above.
const RIBBON_COLOR = parseColor('oklch(0.62 0.24 295)').map((channel) => Math.max(channel, 0));

// How fast energy turns into light. The tone curve reaches about 63% of its
// peak where energy x EXPOSURE is 1. Higher brightens the lone strands and
// makes more of each knot burn out to white.
const EXPOSURE = 1.2;

// The most light the tone curve can give, where 1 is the brightest a
// display shows. Above 1 the knots keep light in reserve for a Bloom
// stacked above the Ribbon, which glows only what passes its threshold.
// Lower flattens the knots toward the strands around them.
const PEAK = 2.5;

export interface RibbonShaderProps {
  /** How many strands the ribbon has, a whole number above 0. */
  strandCount: number;
  /**
   * How thick one strand is, in CSS pixels, from edge to edge. Its bright
   * core is about 40% of that. Accepts a static value or an animation
   * signal.
   */
  strandWidth: AnimatableProp<number>;
}

export function RibbonShader({ strandCount, strandWidth }: RibbonShaderProps) {
  const shaderContext = useShaderContext();

  const strandWidthUniform = useAnimatableUniform<number>(strandWidth);
  // Each rate is integrated on the CPU into a phase uniform (rate x delta
  // per frame), so a change of rate speeds the ribbon up from where it is
  // instead of jumping it. Both follow the engine's reduced-motion time
  // scale.
  const driftPhase = useAnimatableSpeed(SPEED);
  const twistPhase = useAnimatableSpeed(TWIST_ROLL);

  // The canvas size, which sizes the strands' texture and their camera.
  const resize = useResize();

  // ---------------------------------------------
  // Mount the pre-pass and the quad
  // ---------------------------------------------
  // Runs once per mount, and again only when the strand count changes,
  // because the count sets how many strips the mesh holds. Everything else
  // flows through uniforms. The pass and the quad are created and disposed
  // here together, so a Strict Mode remount builds fresh ones (the Strict
  // Mode gotcha in docs/agents/tsl.md).
  useEffect(() => {
    // Outside a ShaderScene there is no renderer to draw the strands with.
    if (!shaderContext) return;

    const strands = createStrandPass({
      shaderContext,
      resize,
      strandCount,
      strandWidth: strandWidthUniform,
      driftPhase,
      twistPhase,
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
    // curve squeezes it into 0..PEAK:
    //
    //   light = PEAK x (1 - exp(-energy x EXPOSURE x color))
    //
    // exp(-x) is 1 at x = 0 and falls toward 0 as x grows, so the light is 0
    // with no energy, rises almost in a straight line while the energy is
    // small, and levels off at PEAK. It can never pass PEAK, so a knot
    // doesn't clip to a flat blob the way the raw sum did.
    //
    // The color goes inside the exponent, which runs the curve once per
    // channel, each at its own rate. A lone strand has little energy, where
    // the curve is still a straight line, so its light is the energy times
    // the color: violet. In a knot every channel has leveled off at PEAK,
    // the weak ones later than the strong ones, so the knot burns out
    // through lavender to white.
    const light = exp(
      energy
        .negate()
        .mul(EXPOSURE)
        .mul(vec3(...RIBBON_COLOR)),
    )
      .oneMinus()
      .mul(PEAK);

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

    const mesh = new Mesh(new PlaneGeometry(2, 2), material);

    shaderContext.scene.add(mesh);

    return () => {
      shaderContext.scene.remove(mesh);
      mesh.geometry.dispose();
      try {
        material.dispose();
      } catch {
        // The renderer is already gone: ShaderScene disposes it before its
        // children's cleanups run, and a material it drew then throws here.
      }
      strands.dispose();
    };
  }, [shaderContext, resize, strandCount, strandWidthUniform, driftPhase, twistPhase]);

  return null;
}
