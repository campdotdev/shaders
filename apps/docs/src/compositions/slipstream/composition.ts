import { defineComposition } from '../define';

export const slipstream = defineComposition({
  slug: 'slipstream',
  title: 'Slipstream',
  description:
    'Sweep across the ribbon to light up the strands. Hold anywhere on the canvas to charge an orb, then release to send a pulse in both directions.',
  defaultPresetName: 'Ultraviolet',
  stack: [
    {
      id: 'field',
      component: 'LinearGradient',
      props: {
        angle: 270,
        stops: [{ color: 'oklch(0.07 0.02 285)' }, { color: 'oklch(0.17 0.06 280)' }],
      },
    },
    {
      id: 'ribbon',
      component: 'Ribbon',
      props: {
        angle: 12,
        colors: ['oklch(0.62 0.24 295)', 'oklch(0.68 0.19 250)'],
        curl: 0.3,
        depthContrast: 0.7,
        hoverPulse: true,
        intro: true,
        mode: 'glow',
        pressPulse: true,
        speed: 1,
        strandCount: 64,
        strandWidth: 3,
        stripeCount: 2,
        stripeDrift: 1,
        swing: 0.15,
        twist: 1.3,
        twistRoll: 0.2,
        wavelength: 1.6,
        width: 0.25,
      },
    },
    { id: 'bloom', component: 'Bloom', props: { radius: 0.5, strength: 0.7 } },
    { id: 'grain', component: 'Grain', props: { intensity: 0.03 } },
  ],
  presets: [
    {
      name: 'Ember',
      props: {
        field: {
          stops: [{ color: 'oklch(0.07 0.02 40)' }, { color: 'oklch(0.17 0.05 45)' }],
        },
        ribbon: {
          colors: ['oklch(0.72 0.19 55)', 'oklch(0.84 0.17 88)'],
          twistRoll: 0.17,
        },
        bloom: { strength: 1.1 },
      },
    },
    {
      name: 'Signal',
      props: {
        field: {
          stops: [{ color: 'oklch(0 0 0)' }, { color: 'oklch(0.12 0.02 170)' }],
        },
        ribbon: {
          colors: ['oklch(0.82 0.19 165)', 'oklch(0.82 0.19 165)'],
          strandCount: 28,
          strandWidth: 5,
        },
        bloom: { radius: 0.25 },
      },
    },
    {
      name: 'Blueprint',
      props: {
        field: {
          stops: [{ color: 'oklch(0.97 0.012 90)' }, { color: 'oklch(0.87 0.03 90)' }],
        },
        ribbon: {
          colors: ['oklch(0.36 0.16 262)', 'oklch(0.34 0.17 285)'],
          mode: 'ink',
        },
        bloom: { strength: 0 },
        grain: { intensity: 0.05 },
      },
    },
  ],
  controls: [
    {
      kind: 'slider',
      entry: 'ribbon',
      path: 'twist',
      label: 'Twist',
      min: 0,
      max: 3,
      step: 0.01,
    },
    {
      kind: 'slider',
      entry: 'ribbon',
      path: 'strandCount',
      label: 'Strand count',
      min: 8,
      max: 128,
      step: 1,
    },
    {
      kind: 'slider',
      entry: 'ribbon',
      path: 'swing',
      label: 'Swing',
      min: 0,
      max: 0.2,
      step: 0.01,
    },
    {
      kind: 'slider',
      entry: 'ribbon',
      path: 'twistRoll',
      label: 'Twist roll',
      min: 0,
      max: 0.6,
      step: 0.01,
    },
    {
      kind: 'slider',
      entry: 'bloom',
      path: 'strength',
      label: 'Bloom',
      min: 0,
      max: 2,
      step: 0.01,
    },
  ],
});
