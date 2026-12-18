import { defineComposition } from '../define';

export const reededGlass = defineComposition({
  slug: 'reeded-glass',
  title: 'Reeded glass',
  description:
    'Slow color drifting behind a pane of fluted glass. Drag across it to pull the color.',
  defaultPresetName: 'Dusk',
  stack: [
    {
      id: 'gradient',
      component: 'LiquidGradient',
      props: {
        angle: 20,
        speed: 0.12,
        stops: [
          { color: 'oklch(0.30 0.11 345)' },
          { color: 'oklch(0.52 0.17 15)' },
          { color: 'oklch(0.76 0.14 45)' },
        ],
        swirl: 1.1,
      },
    },
    { id: 'smudge', component: 'CursorSmudge', props: { decay: 0.35, radius: 0.2, strength: 0.1 } },
    {
      id: 'glass',
      component: 'FlutedGlass',
      props: { dispersion: 0.25, fluteWidth: 44, highlight: 0.2, shadow: 0.25 },
    },
    { id: 'grain', component: 'Grain', props: { intensity: 0.06 } },
    { id: 'vignette', component: 'Vignette', props: { intensity: 0.35 } },
  ],
  presets: [
    {
      name: 'Sea glass',
      props: {
        gradient: {
          stops: [
            { color: 'oklch(0.32 0.08 200)' },
            { color: 'oklch(0.55 0.11 175)' },
            { color: 'oklch(0.80 0.10 150)' },
          ],
          swirl: 0.8,
        },
        glass: { dispersion: 0.15, fluteWidth: 64, highlight: 0.3, refraction: 0.8 },
      },
    },
    {
      name: 'Ember',
      props: {
        gradient: {
          speed: 0.18,
          stops: [
            { color: 'oklch(0.28 0.12 25)' },
            { color: 'oklch(0.55 0.16 50)' },
            { color: 'oklch(0.82 0.15 80)' },
          ],
          swirl: 1.4,
        },
        glass: { crossSection: 'prism', dispersion: 0.4, fluteWidth: 28 },
        vignette: { intensity: 0.45 },
      },
    },
    {
      name: 'Graphite',
      props: {
        gradient: {
          speed: 0.08,
          stops: [
            { color: 'oklch(0.18 0.01 260)' },
            { color: 'oklch(0.42 0.015 260)' },
            { color: 'oklch(0.78 0.01 260)' },
          ],
        },
        glass: { angle: 0, crossSection: 'flat', dispersion: 0, highlight: 0.3, shadow: 0.35 },
        grain: { intensity: 0.08 },
      },
    },
  ],
  controls: [
    { kind: 'color', entry: 'gradient', path: 'stops.0.color', label: 'Shadow' },
    { kind: 'color', entry: 'gradient', path: 'stops.1.color', label: 'Middle' },
    { kind: 'color', entry: 'gradient', path: 'stops.2.color', label: 'Light' },
    {
      kind: 'slider',
      entry: 'gradient',
      path: 'speed',
      label: 'Drift',
      min: 0,
      max: 0.5,
      step: 0.01,
    },
    {
      kind: 'slider',
      entry: 'gradient',
      path: 'swirl',
      label: 'Swirl',
      min: 0,
      max: 2,
      step: 0.01,
    },
    {
      kind: 'slider',
      entry: 'glass',
      path: 'fluteWidth',
      label: 'Flute width',
      min: 12,
      max: 120,
      step: 1,
    },
    {
      kind: 'slider',
      entry: 'glass',
      path: 'crossSection',
      label: 'Glass shape',
      min: 0,
      max: 1,
      step: 0.01,
    },
    {
      kind: 'slider',
      entry: 'glass',
      path: 'dispersion',
      label: 'Color split',
      min: 0,
      max: 0.6,
      step: 0.01,
    },
  ],
});
