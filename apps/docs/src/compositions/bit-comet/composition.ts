import { defineComposition } from '../define';

export const bitComet = defineComposition({
  slug: 'bit-comet',
  title: 'Bit comet',
  description:
    'A heat map on a wall of square pixels. Move across it and a comet of hot cells trails the pointer.',
  defaultPresetName: 'Risograph',
  stack: [
    {
      id: 'field',
      component: 'FractalNoise',
      props: {
        angle: 45,
        balance: 0.5,
        contrast: 3,
        detail: 0.45,
        octaves: 6,
        scale: 4,
        speed: 0.05,
        stops: [
          { color: 'oklch(0 0 0)' },
          { color: 'oklch(0.833 0 0)', position: 0.833 },
          { color: 'oklch(0.833 0 0)' },
        ],
        stretch: 1.5,
      },
    },
    {
      id: 'trail',
      component: 'CursorTrail',
      props: { decay: 0.2, hold: true, intensity: 1.2, radius: 0.1 },
    },
    {
      id: 'palette',
      component: 'PaletteMap',
      props: {
        colors: [
          'oklch(0.97 0.01 90)',
          'oklch(0.45 0.17 265)',
          'oklch(0.68 0.24 0)',
          'oklch(0.88 0.17 95)',
        ],
        pixelSize: 8,
        spread: 1,
      },
    },
    {
      id: 'wall',
      component: 'LedWall',
      props: {
        bleed: 0.3,
        dotSize: 7,
        flicker: 0,
        panelColor: 'oklch(1 0 0)',
        spacing: 8,
        swell: 0,
        variation: 0,
      },
    },
  ],
  presets: [
    {
      name: 'Thermal',
      props: {
        field: {
          stops: [
            { color: 'oklch(0 0 0)' },
            { color: 'oklch(0.9 0 0)', position: 0.9 },
            { color: 'oklch(0.9 0 0)' },
          ],
        },
        palette: {
          colors: [
            'oklch(0.99 0 0)',
            'oklch(0.26 0.039 271)',
            'oklch(0.54 0.18 270)',
            'oklch(0.82 0.158 85)',
            'oklch(0.92 0.215 120)',
            'oklch(0.61 0.195 31)',
          ],
        },
      },
    },
    {
      name: 'Infrared',
      props: {
        field: {
          stops: [
            { color: 'oklch(0 0 0)' },
            { color: 'oklch(0.9 0 0)', position: 0.9 },
            { color: 'oklch(0.9 0 0)' },
          ],
        },
        palette: {
          colors: [
            'oklch(0.12 0.02 280)',
            'oklch(0.30 0.14 290)',
            'oklch(0.50 0.22 340)',
            'oklch(0.68 0.20 30)',
            'oklch(0.84 0.17 75)',
            'oklch(0.97 0.08 100)',
          ],
        },
        wall: { panelColor: 'oklch(0 0 0)' },
      },
    },
    {
      name: 'Newsprint',
      props: {
        palette: {
          colors: ['oklch(0.99 0 0)', 'oklch(0.80 0 0)', 'oklch(0.50 0 0)', 'oklch(0.18 0 0)'],
          pixelSize: 6,
        },
        wall: { dotSize: 5, spacing: 6 },
      },
    },
  ],
  controls: [
    { kind: 'color', entry: 'palette', path: 'colors.0', label: 'Color 1' },
    { kind: 'color', entry: 'palette', path: 'colors.1', label: 'Color 2' },
    { kind: 'color', entry: 'palette', path: 'colors.2', label: 'Color 3' },
    { kind: 'color', entry: 'palette', path: 'colors.3', label: 'Color 4' },
    { kind: 'color', entry: 'palette', path: 'colors.4', label: 'Color 5' },
    { kind: 'color', entry: 'palette', path: 'colors.5', label: 'Color 6' },
    {
      kind: 'slider',
      entry: 'field',
      path: 'speed',
      label: 'Drift',
      min: 0,
      max: 0.3,
      step: 0.01,
    },
    {
      kind: 'slider',
      entry: 'field',
      path: 'scale',
      label: 'Scale',
      min: 1,
      max: 10,
      step: 0.1,
    },
    {
      kind: 'slider',
      entry: 'field',
      path: 'angle',
      label: 'Angle',
      min: 0,
      max: 180,
      step: 1,
    },
    {
      kind: 'slider',
      entry: 'trail',
      path: 'radius',
      label: 'Comet radius',
      min: 0.04,
      max: 0.3,
      step: 0.01,
    },
    {
      kind: 'slider',
      entry: 'trail',
      path: 'decay',
      label: 'Trail length',
      min: 0,
      max: 1.5,
      step: 0.05,
    },
  ],
});
