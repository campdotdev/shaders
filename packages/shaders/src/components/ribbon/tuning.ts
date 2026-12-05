'use client';

// TEMPORARY (build-phase tuning only): the Ribbon's feel constants as
// uniforms, so the demo's "Tuning (dev)" panel can drag them without a
// material rebuild. The defaults gate deletes this file, the `tuning` prop,
// and the panel section, and bakes the landed values into named constants
// in ./strands.ts, ./shader.tsx, and the ribbonPath primitive.
import { useEffect, useMemo } from 'react';

import { uniform } from 'three/tsl';

import { RIBBON_PATH_TUNING_DEFAULTS } from '../../primitives/strand/ribbon-path.js';
import { useShaderContext } from '../../react/hooks/use-shader-context/use-shader-context.js';

/**
 * The feel constants' starting values. The first eight are ribbonPath's own,
 * described beside RIBBON_PATH_TUNING_DEFAULTS. The rest are the Ribbon's.
 * The ones whose names start with `pulse` shape its pulses of light, and
 * the ones that start with `intro` shape its intro.
 */
export const RIBBON_TUNING_DEFAULTS = {
  ...RIBBON_PATH_TUNING_DEFAULTS,
  // How much dimmer the dimmest strand is than the brightest, from 0 to 1.
  // Each strand's seed picks its place between them. 0 lights every strand
  // alike, and higher makes single strands stand out from their neighbors.
  brightnessSpread: 0.4,
  // How much energy the brightest strand adds at its center line. Energy is
  // the Ribbon's word for the summed light before the tone curve shapes it.
  // Higher brightens every strand and widens the knots' burnt-out cores.
  strandEnergy: 0.3,
  // How fast energy turns into light. The tone curve reaches about 63% of
  // its peak where energy x exposure is 1. Higher brightens the lone
  // strands and makes more of each knot burn out to white.
  exposure: 1.2,
  // The most light the tone curve can give, where 1 is the brightest a
  // display shows. Above 1 the knots keep light in reserve for a Bloom
  // stacked above the Ribbon. Lower flattens the knots toward the strands
  // around them.
  peak: 2.5,
  // How much wider and how much brighter a strand draws at its nearest than
  // level with the ribbon's center line, at a depthContrast of 1. 0.6 is 60%
  // more. Higher makes the ribbon read as more solid, and past about 1 the
  // near edge looks like a separate band.
  nearWiden: 0.6,
  nearBrighten: 0.6,
  // How light the deep shade is, as a share of the first color's OKLab
  // lightness, from 0 to 1. The deep shade is the palette's third color. At
  // 1 it is the first color again, and lower darkens it toward black. Light
  // falls with the cube of this, so 0.6 keeps about a fifth of the light.
  deepShade: 0.6,
  // How softly one stripe blends into the next, from 0.01 to 1. Near 0
  // every strand takes one of the three colors outright. At 1 the stripes
  // melt into each other and most strands are a blend.
  stripeSoftness: 0.6,
  // Ink mode only: how fast energy turns into coverage. Coverage reaches
  // about 63% where energy x inkDensity is 1. Higher makes each strand a
  // more solid line and fills the knots in sooner. Lower thins the ink
  // toward a wash.
  inkDensity: 4,
  // How fast a pulse's light runs along a strand once the cursor lets it
  // go, in canvas heights per second. Higher carries it further before it
  // fades.
  pulseSpeed: 0.5,
  // How long the tail behind a running piece of light is, in canvas
  // heights: the light is down to about 37% this far back. Higher leaves
  // more of the strand lit behind it.
  pulseTail: 1.5,
  // How long a pulse lasts on one strand, in seconds, from when that
  // strand's pulse starts. It fades the whole way, so higher also keeps it
  // bright for longer. A sweep is drawn in straight pieces, each a life
  // divided by the slot count long, so higher also makes the pieces longer
  // and a curved sweep more angular.
  pulseLife: 2.5,
  // How many times brighter than its own energy a strand is at the head of
  // a new pulse. 1 shows no pulse at all.
  pulseGain: 7,
  // How long the last strand's light waits before it starts to run along
  // the strand, in seconds. Each strand's seed picks its wait, from none to
  // all of this, and until then the light stays where the cursor left it.
  // 0 lets every strand go together, and higher scatters them.
  pulseStagger: 0.15,
  // How close to a strand the cursor has to pass to light it, in CSS
  // pixels. The light fades out over the outer half of this. Higher lights
  // more strands either side of the cursor.
  pulseReach: 24,
  // How far apart along the strands the lit pieces of one sweep are slid,
  // in canvas heights. Each strand's piece lands up to half of this before
  // or after the spot the cursor crossed it. 0 lines the pieces up into a
  // band along the cursor's path, and higher breaks the band into
  // scattered dashes.
  pulseScatter: 0.08,
  // How unevenly the strands take a pulse, from 0 to 1. 0 lights every
  // strand under a sweep alike. At 1 the strand that takes the least stays
  // dark.
  pulseUnevenness: 0.7,
  // How long one strand takes to draw in, in seconds, from where the
  // ribbon comes onto the canvas to where it leaves. Higher is slower and
  // calmer.
  introSeconds: 1.5,
  // How long after the first strand the last one starts to draw in, in
  // seconds. Each strand's seed picks its wait, from none to all of this,
  // so the strands' tips form a ragged edge. 0 starts every strand
  // together, as one flat front. The whole intro takes introSeconds plus
  // this.
  introStagger: 0.3,
  // How long the soft edge at a strand's tip is, in canvas heights: the
  // strand fades from full to nothing over this much of its length. 0
  // cuts the tip off square, and higher fades it out over a longer
  // stretch.
  introSoftness: 0.4,
  // How many times brighter than its own energy a strand is at its tip
  // while it draws in. The intro's head is that brighter stretch. 1 shows
  // no head at all.
  introHeadGain: 4,
  // How far behind the tip the head's light reaches, in canvas heights:
  // the lift falls from all of introHeadGain at the tip to none this far
  // back. Higher draws a longer bright streak.
  introHeadLength: 0.15,
};

/** The feel constants that ride uniforms. */
type TuningName = keyof typeof RIBBON_TUNING_DEFAULTS;

/**
 * How many points along each strand the mesh holds. The ribbon is drawn as
 * straight segments between them, so more follow a tight bend more smoothly
 * and cost more vertices. At 361 a segment is a few pixels long on a wide
 * canvas. Not a uniform: a change rebuilds the mesh.
 */
export const DEFAULT_SAMPLE_COUNT = 361;

/**
 * TEMPORARY (build-phase tuning only): overrides for the Ribbon's feel
 * constants. A field left out keeps its default. Removed at the defaults
 * gate.
 */
export type RibbonTuning = Partial<Record<TuningName, number>> & {
  /** How many points along each strand the mesh holds, a whole number above 1. */
  sampleCount?: number;
};

/** One float uniform per feel constant, the same objects for the component's whole life. */
export type RibbonTuningUniforms = Record<TuningName, ReturnType<typeof uniform<number>>>;

// Every feel constant's name, for the effect below to walk. `satisfies`
// makes a misspelled name a type error.
const TUNING_NAMES = [
  'swayRatio2',
  'swayRatio3',
  'swayShare2',
  'swayShare3',
  'depthSway',
  'spacingShift',
  'wobbleSize',
  'wobbleRate',
  'brightnessSpread',
  'strandEnergy',
  'exposure',
  'peak',
  'nearWiden',
  'nearBrighten',
  'deepShade',
  'stripeSoftness',
  'inkDensity',
  'pulseSpeed',
  'pulseTail',
  'pulseLife',
  'pulseGain',
  'pulseStagger',
  'pulseReach',
  'pulseScatter',
  'pulseUnevenness',
  'introSeconds',
  'introStagger',
  'introSoftness',
  'introHeadGain',
  'introHeadLength',
] as const satisfies readonly TuningName[];

/**
 * The feel constants as uniforms, kept in step with the `tuning` prop. A
 * uniform is a value the shader reads that JS can change without a rebuild.
 */
export function useRibbonTuning(tuning: RibbonTuning | undefined): RibbonTuningUniforms {
  const shaderContext = useShaderContext();

  // Created once and never replaced: the materials capture these nodes when
  // they compile (the uniform-stability gotcha in docs/agents/tsl.md).
  const uniforms = useMemo<RibbonTuningUniforms>(() => {
    const start = RIBBON_TUNING_DEFAULTS;

    return {
      swayRatio2: uniform(start.swayRatio2),
      swayRatio3: uniform(start.swayRatio3),
      swayShare2: uniform(start.swayShare2),
      swayShare3: uniform(start.swayShare3),
      depthSway: uniform(start.depthSway),
      spacingShift: uniform(start.spacingShift),
      wobbleSize: uniform(start.wobbleSize),
      wobbleRate: uniform(start.wobbleRate),
      brightnessSpread: uniform(start.brightnessSpread),
      strandEnergy: uniform(start.strandEnergy),
      exposure: uniform(start.exposure),
      peak: uniform(start.peak),
      nearWiden: uniform(start.nearWiden),
      nearBrighten: uniform(start.nearBrighten),
      deepShade: uniform(start.deepShade),
      stripeSoftness: uniform(start.stripeSoftness),
      inkDensity: uniform(start.inkDensity),
      pulseSpeed: uniform(start.pulseSpeed),
      pulseTail: uniform(start.pulseTail),
      pulseLife: uniform(start.pulseLife),
      pulseGain: uniform(start.pulseGain),
      pulseStagger: uniform(start.pulseStagger),
      pulseReach: uniform(start.pulseReach),
      pulseScatter: uniform(start.pulseScatter),
      pulseUnevenness: uniform(start.pulseUnevenness),
      introSeconds: uniform(start.introSeconds),
      introStagger: uniform(start.introStagger),
      introSoftness: uniform(start.introSoftness),
      introHeadGain: uniform(start.introHeadGain),
      introHeadLength: uniform(start.introHeadLength),
    };
  }, []);

  // Copy the prop into the uniforms, then ask for a frame, because a parked
  // scene repaints nothing on a bare write (the bare-uniform-write gotcha in
  // docs/agents/tsl.md).
  useEffect(() => {
    for (const name of TUNING_NAMES) {
      uniforms[name].value = tuning?.[name] ?? RIBBON_TUNING_DEFAULTS[name];
    }
    shaderContext?.scheduler.requestRender();
  }, [shaderContext, uniforms, tuning]);

  return uniforms;
}
