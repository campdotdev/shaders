/**
 * Composition 4, Slipstream (SHA-358): one ribbon of glowing strands that
 * crosses a near-black field on a shallow diagonal. Its knots burn almost
 * white, and Bloom spreads them into haze. Bloom sits directly above the
 * Ribbon, so it catches the knots before Grain adds its noise. SHA-332 holds
 * the direction brief.
 */
import { defineComposition } from '../define';

export const slipstream = defineComposition({
  slug: 'slipstream',
  title: 'Slipstream',
  description:
    'Sweep across the ribbon to light up the strands. Hold anywhere on the canvas to charge an orb, then release to send a pulse in both directions.',
  defaultPresetName: 'Ultraviolet',
  stack: [
    // The field: near-black at the top, lifted a little toward violet at the
    // bottom. angle 270 runs the stops from top to bottom.
    {
      id: 'field',
      component: 'LinearGradient',
      props: {
        angle: 270,
        stops: [{ color: 'oklch(0.07 0.02 285)' }, { color: 'oklch(0.17 0.06 280)' }],
      },
    },
    // Violet and electric blue, 45° of hue apart. Every prop that shapes the
    // look is set here, the ones that equal the Ribbon's defaults included,
    // because those defaults are first guesses that SHA-337 will change. The
    // motion numbers assume the page's 3:2 canvas, which is 1.5 canvas
    // heights wide.
    //   - twist 1.3 turns the ribbon over 1.3 times per canvas height, which
    //     puts two knots in frame.
    //   - A knot travels twistRoll / twist canvas heights per second, so
    //     0.2 carries one across the canvas in about 10 s.
    //   - speed 1 is the Ribbon's own slow drift: a glance sees a still
    //     ribbon, and about 10 s of watching sees its waves change shape.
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
    // The knots pass 1, so they clear the threshold and spread into haze.
    { id: 'bloom', component: 'Bloom', props: { radius: 0.5, strength: 0.7 } },
    // A dark gradient shows bands on an 8-bit display. A little grain breaks
    // them up.
    { id: 'grain', component: 'Grain', props: { intensity: 0.03 } },
  ],
  presets: [
    {
      // A hot filament in a bulb: amber and gold on a warm black, with the
      // knots rolling slower, about 11 s across, under a stronger Bloom.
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
      // An oscilloscope trace: one cyan-green on black, in fewer and wider
      // strands, under a tighter Bloom. Both colors are the same, so the
      // stripes are that color and its deep shade.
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
      // Ink on paper: deep blue and indigo strands over an off-white sheet.
      // Ink covers what is beneath instead of adding light, so Bloom is off,
      // which also skips its GPU work, and Grain rises to read as paper.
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
  // The colors stay with the presets.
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
    // Each step rebuilds the strands' mesh. The slider writes on every
    // change, as it does on the Ribbon's own page.
    {
      kind: 'slider',
      entry: 'ribbon',
      path: 'strandCount',
      label: 'Strand count',
      min: 8,
      max: 128,
      step: 1,
    },
    // At the canvas's left and right edges the 12° tilt already carries the
    // ribbon's center 0.16 canvas heights off the middle, and half its width
    // is 0.125, so past a swing of about 0.2 an edge can leave the canvas.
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
