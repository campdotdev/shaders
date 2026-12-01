'use client';

// The LED wall's GPU half: a post-process effect that screens the rendered
// scene into a grid of square dots, one per cell, each lit with the color
// the scene had at that cell's center. The wrapper (./led-wall.tsx)
// supplies the props. Two overlay hooks do the work: a base-pass uv snap so
// every pixel in a cell samples the same scene color, then a color pass
// that masks each cell down to its dot, breathes its brightness with a
// per-dot flicker, swells it toward `swellCenter`, and fills the gaps with
// the panel color and `bleed`'s share of the scene.
import { useEffect, useMemo } from 'react';

import {
  abs,
  float,
  floor,
  length,
  max,
  mix,
  screenSize,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec4,
} from 'three/tsl';
import { Vector4 } from 'three/webgpu';

import { stableHash, stableHashUint } from '../../engine.js';
import type {
  AnimatableProp,
  PositionProp,
} from '../../react/hooks/animatable-signal/animatable-signal.js';
import { useAnimatablePoint } from '../../react/hooks/use-animatable-point/use-animatable-point.js';
import { useAnimatableSpeed } from '../../react/hooks/use-animatable-speed/use-animatable-speed.js';
import { useAnimatableUniform } from '../../react/hooks/use-animatable-uniform/use-animatable-uniform.js';
import { useAspectUniform } from '../../react/hooks/use-aspect-uniform/use-aspect-uniform.js';
import { useBasePassUv } from '../../react/hooks/use-base-pass-uv/use-base-pass-uv.js';
import { usePostProcessPass } from '../../react/hooks/use-overlay-pass/use-overlay-pass.js';
import { useResize } from '../../react/hooks/use-resize/use-resize.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';
import { useStaticSceneHint } from '../../react/hooks/use-static-hint/use-static-hint.js';
import { parseColor } from '../shared/color.js';
import { isLedWallStatic } from './static.js';

export interface LedWallShaderProps {
  /** Cell pitch in CSS pixels. Accepts a static value or an animation signal. */
  spacing: AnimatableProp<number>;
  /**
   * Edge of the square dot in CSS pixels. Accepts a static value or an
   * animation signal.
   */
  dotSize: AnimatableProp<number>;
  /**
   * How much of the scene shows between the dots. 0 shows only the panel
   * there, 1 leaves the scene untouched. Accepts a static value or an
   * animation signal.
   */
  bleed: AnimatableProp<number>;
  /**
   * Color of the panel behind the dots (hex, `oklch()`, or `oklab()`). It
   * fills the gaps, and a dim or flickering dot fades toward it. Unset is a
   * transparent panel, so the page shows through.
   */
  panelColor: string | undefined;
  /**
   * How unevenly the dots are lit, 0 to 1. Each dot keeps its own fixed
   * brightness, up to this fraction below full. 0 lights every dot the same,
   * 0.5 lets a dot sit anywhere from half to full brightness, and 1 lets a
   * dot go fully dark. Accepts a static value or an animation signal.
   */
  variation: AnimatableProp<number>;
  /**
   * How deep each dot's brightness breathes over time, on its own phase and
   * tempo. 0 holds every dot still, 1 takes each dot all the way to dark at
   * the bottom of every breath. Accepts a static value or an animation
   * signal.
   */
  flicker: AnimatableProp<number>;
  /**
   * Tempo of the flicker. Each dot breathes between 0.8 and 1.2 times this
   * rate, and 1 is roughly one breath every six seconds. Accepts a static
   * value or an animation signal.
   */
  speed: AnimatableProp<number>;
  /**
   * Center of the swell: the point the dots grow toward, 0..1 across the
   * canvas with `[0, 0]` at the top-left corner. Pass `"cursor"` to follow
   * the pointer, which parks the swell below the canvas while the pointer is
   * off it. Accepts a static value or an animation signal.
   */
  swellCenter: PositionProp;
  /**
   * Reach of the swell from its center, in canvas units where 1 is the
   * canvas height. Accepts a static value or an animation signal.
   */
  swellRadius: AnimatableProp<number>;
  /**
   * How much a dot grows at the swell center, as a fraction of its edge. 0
   * turns the swell off, 1 doubles the edge at the center, and the cell caps
   * it so a dot never touches its neighbour. Accepts a static value or an
   * animation signal.
   */
  swell: AnimatableProp<number>;
}

// ---------------------------------------------
// Constants
// ---------------------------------------------
// Width of the anti-aliasing band across a dot's rim, in device pixels.
// Wider softens every dot into a blur; narrower stair-steps the rim on 1x
// displays. 0.7 is under one pixel, so the band touches only the pixels the
// rim actually crosses.
const RIM_SOFTNESS_PX = 0.7;

// Smallest reach the swell's smoothstep may use, in canvas units. The
// smoothstep runs from 0 out to swellRadius, and both GLSL ES and WGSL
// need that upper edge strictly above the lower one: GLSL ES leaves the
// result undefined otherwise, and WGSL divides by their difference. A
// swellRadius of 0 or below therefore clamps to this, which reaches no
// cell center in practice, so it reads as the swell switched off.
const MIN_SWELL_RADIUS = 1e-4;

// Where a `"cursor"` swell center waits while the pointer is off the canvas,
// before its first move included, in the same 0..1 frame as the prop: one
// canvas height below the bottom edge. The shared cursor would otherwise
// rest at the canvas center and swell a cluster of dots there for a pointer
// that is not on the canvas. The nearest dot is then a full canvas height
// away, beyond the default 0.6 reach, so no dot moves. A swellRadius of 1 or
// more would reach the bottom row. A pointer entering the canvas brings the
// center in from below, and one leaving sends it back.
const SWELL_CENTER_PARKED = [0.5, 2] as const;

// The brightness dials are applied in a gamma-encoded approximation of
// display space rather than in the linear light the pass composes in. In
// linear light a factor of 0.7 reads as about 0.85 on screen, so the
// flicker dial did nothing visible until 0.7. Raising the factor to this
// power before it multiplies the pixel makes the flicker and the variance
// read evenly to the eye. Dither quantizes with the same constant for the
// same reason.
const GAMMA = 2.2;

export function LedWallShader({
  spacing,
  dotSize,
  bleed,
  panelColor,
  variation,
  flicker,
  speed,
  swellCenter,
  swellRadius,
  swell,
}: LedWallShaderProps) {
  // The dials live in uniforms: values the CPU can update each frame without
  // rebuilding the shader, tracking either a static number or an animation
  // signal.
  const spacingUniform = useAnimatableUniform(spacing);
  const dotSizeUniform = useAnimatableUniform(dotSize);
  const bleedUniform = useAnimatableUniform(bleed);
  const variationUniform = useAnimatableUniform(variation);
  const flickerUniform = useAnimatableUniform(flicker);
  // Speed is the exception to the uniform-per-dial pattern: useAnimatableSpeed
  // integrates it into a phase (speed x delta summed on the CPU each frame,
  // already scaled for reduced motion), so a speed change shifts the tempo
  // without snapping every dot to a new point in its breath.
  const phaseUniform = useAnimatableSpeed(speed);
  // swellCenter is already a screen-style pair, [0, 0] at the top-left, the
  // same frame the pass's uv() reads, so it needs no conversion.
  const swellCenterUniform = useAnimatablePoint(swellCenter, {
    cursorInitial: SWELL_CENTER_PARKED,
  });
  const swellRadiusUniform = useAnimatableUniform(swellRadius);
  const swellUniform = useAnimatableUniform(swell);

  // The render-on-demand vote: the scene may stop drawing only when nothing
  // on the wall can change between frames. static.ts says why the swell's
  // strength and a cursor-driven swell center do not count and why speed
  // does.
  useStaticSceneHint(isLedWallStatic({ flicker, speed, swell, swellCenter }));

  // ---------------------------------------------
  // CSS pixels -> device pixels
  // ---------------------------------------------
  // spacing and dotSize are in CSS pixels so the look matches on 1x and 3x
  // displays, but screenSize below counts device pixels. The renderer's
  // pixel ratio converts between them; useResize re-fires on monitor moves
  // and browser zoom, when that ratio changes. Created once and never
  // replaced, so the passes can depend on it without re-registering.
  const shaderContext = useShaderContext();
  const resize = useResize();
  const dprUniform = useMemo(
    () => uniform(resize.get()[2] || 1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const apply = () => {
      const rendererRatio = shaderContext?.renderer.three.getPixelRatio();

      dprUniform.value =
        rendererRatio !== undefined && rendererRatio > 0 ? rendererRatio : resize.get()[2] || 1;
      // A bare uniform write repaints nothing on a static scene, so ask for
      // a frame; requestRender returns at once unless the scene is idle.
      shaderContext?.scheduler.requestRender();
    };

    apply();

    return resize.on('change', apply);
  }, [resize, dprUniform, shaderContext]);

  // ---------------------------------------------
  // Track the canvas aspect ratio
  // ---------------------------------------------
  // The distance math below multiplies the horizontal offset by
  // width/height so the swell's reach stays a circle on a wide canvas.
  // useAspectUniform keeps the ratio current across resizes.
  const aspectUniform = useAspectUniform();

  // ---------------------------------------------
  // The panel color
  // ---------------------------------------------
  // The panel is a premultiplied rgba color: each channel already scaled by
  // the alpha, the form the scene texture uses. An unset panel is all zeros,
  // fully transparent, and a set one is opaque, so its rgb needs no scaling.
  // The Vector4 and its uniform are created once and written in place, so a
  // color change never re-registers the pass (the uniform-stability gotcha in
  // docs/agents/tsl.md).
  const panelVec = useMemo(() => new Vector4(0, 0, 0, 0), []);
  const panelUniform = useMemo(() => uniform(panelVec), [panelVec]);

  useEffect(() => {
    if (panelColor === undefined) {
      panelVec.set(0, 0, 0, 0);
    } else {
      const [red, green, blue] = parseColor(panelColor);

      panelVec.set(red, green, blue, 1);
    }

    // A bare uniform write repaints nothing on a static scene (the
    // bare-uniform-write gotcha in docs/agents/tsl.md).
    shaderContext?.scheduler.requestRender();
  }, [panelColor, panelVec, shaderContext]);

  // ---------------------------------------------
  // Snap the scene sample to the cell center
  // ---------------------------------------------
  // The color pass can only restyle each pixel; giving a whole cell ONE
  // scene color means resampling the scene at one shared point per cell.
  // This warp runs where the scene texture is sampled. The coordinate is
  // the same screen-oriented uv the color pass reads, (0, 0) at the
  // top-left, so the grid anchors there in both passes and the sampled
  // cells and the drawn dots never drift apart.
  useBasePassUv(
    (coordinate) => {
      const cellPx = spacingUniform.mul(dprUniform).max(1);
      const pixel = coordinate.mul(screenSize);
      const snapped = floor(pixel.div(cellPx)).add(0.5).mul(cellPx);

      return snapped.div(screenSize);
    },
    [spacingUniform, dprUniform],
  );

  // ---------------------------------------------
  // The pass: cell -> dot mask -> compose
  // ---------------------------------------------
  // A post-process pass: the callback receives each already-rendered pixel
  // (`input`, rgba, already snapped to its cell's color) and returns a
  // replacement.
  usePostProcessPass(
    (input) => {
      // Which cell is this pixel in, and where inside it? uv() in a
      // post-process pass is screen-oriented: (0, 0) is the top-left corner
      // and y grows downward, the same frame as CSS and as the cursor
      // input. That is the opposite of a mesh's uv(), where v grows upward,
      // which is why this file never flips y and never passes screenOrigin
      // to useAnimatablePoint, unlike DotField. Vignette is the model.
      // cellLocal runs -0.5..0.5 across the cell with 0 at its center.
      const cellPx = spacingUniform.mul(dprUniform).max(1);
      const pixel = uv().mul(screenSize);
      const cellCoord = pixel.div(cellPx);
      const cellIndex = floor(cellCoord);
      const cellLocal = cellCoord.sub(cellIndex).sub(0.5);

      // ---------------------------------------------
      // Per-cell randomness
      // ---------------------------------------------
      // One u32 seed per cell: hash the integer y index, add it to the x
      // index, and hash the sum. Every stream below chains forward from that
      // seed with another stableHashUint, staying in u32 the whole way, and
      // only takes a float (stableHash) at the point it is actually used, per
      // the seeded-randomness gotcha. That gives three decorrelated streams
      // off one cell: levelRandom sets the dot's permanent brightness, and
      // phaseRandom and tempoRandom offset and retune its flicker.
      const cellSeed = stableHashUint(
        cellIndex.x.toUint().add(stableHashUint(cellIndex.y.toUint())),
      );
      const levelSeed = stableHashUint(cellSeed);
      const levelRandom = stableHash(levelSeed);
      const phaseSeed = stableHashUint(levelSeed);
      const phaseRandom = stableHash(phaseSeed);
      const tempoRandom = stableHash(stableHashUint(phaseSeed));

      // ---------------------------------------------
      // Brightness: static variation times flicker
      // ---------------------------------------------
      // Each dot sits at its own permanent level, 1 minus a random share of
      // the variation, clamped to 0..1 so the level never goes negative. At
      // variation 0 every dot sits at full. Then it breathes: a sine on the
      // accumulated phase at a per-dot tempo between
      // 0.8 and 1.2, offset by a per-dot phase so the dots never breathe in
      // step. The wave is pushed into 0..1, scaled by the flicker dial, and
      // subtracted from 1: flicker 0 leaves the level untouched, flicker 1
      // takes the dot all the way to dark at the bottom of each breath.
      const staticLevel = levelRandom.mul(variationUniform.clamp(0, 1)).oneMinus();
      const tempo = tempoRandom.mul(0.4).add(0.8);
      const breath = sin(phaseUniform.mul(tempo).add(phaseRandom.mul(Math.PI * 2)))
        .mul(0.5)
        .add(0.5);
      const flickerTerm = breath.mul(flickerUniform).oneMinus();
      const brightness = staticLevel.mul(flickerTerm);

      // max(0) first: a wide-gamut input can carry a negative channel and
      // pow() of a negative breaks WGSL const-eval. brightness itself is a
      // product of 0..1 terms, so the guard is for safety, not for a case
      // that occurs.
      const displayBrightness = brightness.max(0).pow(GAMMA);

      // ---------------------------------------------
      // The swell: dots grow toward a point
      // ---------------------------------------------
      // The cell's center in the pass's screen frame, so it compares with
      // the swell center uniform directly. Evaluated per CELL, not per
      // pixel, so a dot grows as one piece. Then the aspect-corrected
      // distance from the swell center, and a smoothstep from 0 out to the
      // radius, flipped with oneMinus so the term is 1 at the center and 0
      // past the radius. The edges have to ascend: GLSL ES leaves smoothstep
      // undefined when the first edge is not below the second, and the
      // WebGL2 fallback is what headless Playwright and CI render on, which
      // is also why the radius is clamped to MIN_SWELL_RADIUS. The dot's
      // half-edge below grows by swell times that term.
      const cellCenterPx = cellIndex.add(0.5).mul(cellPx);
      const cellCenterUv = cellCenterPx.div(screenSize);
      const toSwellCenter = cellCenterUv.sub(swellCenterUniform);
      const swellDistance = length(vec2(toSwellCenter.x.mul(aspectUniform), toSwellCenter.y));
      const nearSwellCenter = smoothstep(
        float(0),
        swellRadiusUniform.max(MIN_SWELL_RADIUS),
        swellDistance,
      ).oneMinus();

      // The dot's half-edge in cell units. dotSize in device pixels over the
      // cell pitch gives the edge as a fraction of the cell; half of it is
      // the distance from the center to the rim. The swell then grows that
      // by up to swell's fraction, at the swell center. min(0.5) comes last
      // so a dot never crosses into the next cell, whether it got there from
      // a large dotSize or from a strong swell.
      const halfEdge = dotSizeUniform
        .mul(dprUniform)
        .div(cellPx)
        .mul(0.5)
        .mul(nearSwellCenter.mul(swellUniform).add(1))
        .min(0.5);

      // Signed distance to the square's rim: the larger of the two axis
      // distances from the center, minus the half-edge. Negative inside,
      // positive outside, zero on the rim. max(|x|, |y|) is what makes the
      // shape a square rather than length()'s circle.
      const squareDistance = max(abs(cellLocal.x), abs(cellLocal.y)).sub(halfEdge);

      // The same ascending smoothstep and oneMinus flip as at the swell
      // above: pixels deeper than one rim-width inside get 1, pixels past
      // it outside get 0, and the band across the rim fades smoothly. The
      // width is in device pixels converted into cell units, so it stays
      // sub-pixel at any pitch.
      const rim = float(RIM_SOFTNESS_PX).div(cellPx);
      const dotMask = smoothstep(rim.negate(), rim, squareDistance).oneMinus();

      // Compose. factor says how much of the scene a pixel shows. Inside the
      // dot it is the dot's brightness in display space, so the static level
      // and the flicker only ever apply to lit dots. In the gaps it is bleed.
      const factor = mix(bleedUniform, displayBrightness, dotMask);

      // The scene over the panel, with the premultiplied "over" rule: the
      // panel shows through wherever the scene's own alpha leaves room. The
      // scene texture is premultiplied by construction, because the scene
      // blends over a transparent clear. vec4(0, 0, 0, 0).add(...) lifts the
      // vec uniform into a node receiver (the vec-uniform gotcha in
      // docs/agents/tsl.md).
      const panel = vec4(0, 0, 0, 0).add(panelUniform);
      const sceneOverPanel = vec4(input).add(panel.mul(input.a.oneMinus()));

      // Then fade from the panel to that by factor: 0 is the panel alone, 1
      // is the full scene over it. A transparent panel is all zeros, so this
      // reduces to the scene times factor, exactly what the wall drew before
      // the panel existed: a dim dot or a gap turns transparent and the page
      // shows through.
      return mix(panel, sceneOverPanel, factor);
    },
    [
      spacingUniform,
      dotSizeUniform,
      bleedUniform,
      variationUniform,
      flickerUniform,
      phaseUniform,
      swellUniform,
      swellCenterUniform,
      swellRadiusUniform,
      aspectUniform,
      dprUniform,
      panelUniform,
    ],
  );

  return null;
}
