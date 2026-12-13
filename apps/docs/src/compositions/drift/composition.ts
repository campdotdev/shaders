/**
 * Drift (SHA-319) uses one Swells surface for glowing ridges, still dunes,
 * and moving satin. Ember supplies the Gallery poster and the initial view.
 * Each preset keeps the camera sway and the intro that Swells owns.
 */
import { defineComposition } from '../define';

const EMBER_HAZE = 'oklch(0.245 0.096 26)';
const EMBER_STOPS = [
  { color: EMBER_HAZE, position: 0 },
  { color: 'oklch(0.085 0.018 330)', position: 1 },
];

// The dune camera looks 4° down through a 32° vertical field of view.
// Half the frame spans tan(16°) at unit distance. The horizon sits
// 0.5 * tan(4°) / tan(16°) above center, measured in frame heights.
// The light is 10° to the right. Divide its offset by the Gallery's 3:2
// aspect ratio to get a fraction of the width. The glow stays fixed when
// the viewer opens a wider or narrower full-screen view (SHA-366).
const HORIZON_Y = 0.378;
const SUN_X = 0.705;
const DUSK_HAZE = 'oklch(0.80 0.13 50)';
const SAND_HAZE = 'oklch(0.71 0.10 248)';
const SILK_HAZE = 'oklch(0.30 0.13 310)';
const SILK_SKY = 'oklch(0.14 0.05 285)';

// The dunes share a camera and a shape. Presets inherit Ember's props,
// so both need to turn off the lift and travel and restore the fine ripples.
const DUNES = {
  altitude: 1.5,
  angle: 130,
  billow: 0,
  billowSpeed: 0.12,
  gather: 0,
  glideSpeed: 0.3,
  glintSize: 0.02,
  haze: 0.05,
  parallax: 0.6,
  relief: 0.9,
  ripples: 0.6,
  scale: 3,
  sharpness: 0.9,
  sheenFocus: 12,
  sheenStretch: 1,
  swellSpeed: 0,
  tilt: 4,
};

export const drift = defineComposition({
  slug: 'drift',
  title: 'Drift',
  description:
    'Orange light traces moving ridges. Move the pointer from side to side to shift the view.',
  defaultPresetName: 'Ember',
  stack: [
    // The glow covers the sky (SHA-365). Its outer stops supply the sky
    // colors wherever the haze lets the backdrop show through.
    { id: 'sky', component: 'LinearGradient', props: { angle: 90, stops: EMBER_STOPS } },
    {
      id: 'glow',
      component: 'RadialGradient',
      props: { center: [0.631, HORIZON_Y], radius: 0.5, stops: EMBER_STOPS, stretch: 3.5 },
    },
    // A steep view keeps the horizon above the frame. A low light catches
    // the moving crests, and very little skylight reaches the dark faces.
    {
      id: 'swells',
      component: 'Swells',
      props: {
        altitude: 3.35,
        angle: 48,
        billow: 0.9,
        billowSpeed: 0.09,
        color: 'oklch(0.64 0.249 29)',
        fieldOfView: 32,
        gather: 0.93,
        glideSpeed: 0.06,
        glintSize: 0.02,
        glints: 0,
        haze: 0.017,
        hazeColor: EMBER_HAZE,
        intro: true,
        lightAngle: 10,
        lightHeight: 1,
        parallax: 0.18,
        parallaxCenter: 'cursor',
        relief: 0.27,
        rimGlow: 0.55,
        ripples: 0,
        scale: 10,
        shadowColor: 'oklch(0.07 0.012 300)',
        shadows: 0,
        sharpness: 0.55,
        sheen: 0.9,
        sheenColor: 'oklch(0.763 0.205 48)',
        sheenFocus: 64,
        sheenStretch: 3,
        skylight: 0.08,
        swellSpeed: 0.19,
        tilt: 52,
      },
    },
    // A low threshold lets the red slopes glow along with the orange tips.
    { id: 'bloom', component: 'Bloom', props: { strength: 1, threshold: 0.08 } },
    { id: 'grain', component: 'Grain', props: { intensity: 0.003 } },
  ],
  presets: [
    {
      name: 'Dusk',
      props: {
        sky: {
          stops: [
            { color: DUSK_HAZE, position: 1 - HORIZON_Y },
            { color: 'oklch(0.64 0.15 15)', position: 0.82 },
            { color: 'oklch(0.42 0.14 300)', position: 1 },
          ],
        },
        // Stretch the sunset along the horizon. The ramp spans peach to
        // violet to keep the full sunset from the rough scene.
        glow: {
          center: [SUN_X, HORIZON_Y],
          stops: [
            { color: 'oklch(0.94 0.10 88)', position: 0 },
            { color: 'oklch(0.84 0.13 62)', position: 0.16 },
            { color: 'oklch(0.66 0.15 18)', position: 0.5 },
            { color: 'oklch(0.42 0.14 300)', position: 1 },
          ],
        },
        swells: {
          ...DUNES,
          color: 'oklch(0.80 0.12 65)',
          glints: 0.6,
          hazeColor: DUSK_HAZE,
          lightHeight: 3,
          rimGlow: 0.6,
          shadowColor: 'oklch(0.34 0.09 320)',
          shadows: 0.85,
          sheen: 0.15,
          sheenColor: 'oklch(0.95 0.07 80)',
          skylight: 0.6,
        },
        bloom: { strength: 0.3, threshold: 0.7 },
        grain: { intensity: 0.06 },
      },
    },
    {
      name: 'White sands',
      props: {
        sky: {
          stops: [
            { color: 'oklch(0.88 0.04 235)', position: 1 - HORIZON_Y },
            { color: 'oklch(0.66 0.11 250)', position: 1 },
          ],
        },
        // The high sun leaves a faint wash at the top of the frame. The
        // closely spaced lightness values keep the sky pale.
        glow: {
          center: [SUN_X, 0],
          radius: 0.28,
          stops: [
            { color: 'oklch(0.87 0.05 238)', position: 0 },
            { color: 'oklch(0.78 0.085 244)', position: 0.45 },
            { color: SAND_HAZE, position: 1 },
          ],
        },
        swells: {
          ...DUNES,
          color: 'oklch(0.96 0.035 88)',
          glints: 0.8,
          hazeColor: SAND_HAZE,
          lightHeight: 45,
          rimGlow: 0.2,
          shadowColor: 'oklch(0.64 0.05 262)',
          shadows: 0.7,
          sheen: 0.1,
          sheenColor: 'oklch(0.99 0.01 95)',
          skylight: 0.6,
        },
        bloom: { strength: 0.3, threshold: 1.2 },
        grain: { intensity: 0.06 },
      },
    },
    {
      name: 'Silk',
      props: {
        sky: {
          stops: [
            { color: SILK_HAZE, position: 1 - HORIZON_Y },
            { color: SILK_SKY, position: 1 },
          ],
        },
        glow: {
          stops: [
            { color: 'oklch(0.70 0.17 345)', position: 0 },
            { color: 'oklch(0.48 0.19 325)', position: 0.2 },
            { color: SILK_HAZE, position: 0.55 },
            { color: SILK_SKY, position: 1 },
          ],
        },
        // The folds lift in place. The sheen supplies the soft highlight
        // on its own, so strength 0 skips Bloom's extra passes.
        swells: {
          altitude: 3.2,
          angle: 42,
          bend: 0.7,
          billow: 0.8,
          billowSpeed: 0.12,
          color: 'oklch(0.68 0.155 350)',
          gather: 0.65,
          glideSpeed: 0,
          glintSize: 0.02,
          glints: 0,
          haze: 0,
          hazeColor: SILK_HAZE,
          lightHeight: 32,
          parallax: 0.08,
          relief: 0.52,
          rimGlow: 0.04,
          ripples: 0,
          scale: 6,
          shadowColor: 'oklch(0.30 0.10 334)',
          shadows: 0,
          sharpness: 0.25,
          sheen: 0.36,
          sheenColor: 'oklch(0.91 0.065 5)',
          sheenFocus: 18,
          sheenStretch: 2.5,
          skylight: 0.3,
          stretch: 2.4,
          swellSpeed: 0,
          tilt: 48,
        },
        bloom: { strength: 0, threshold: 0.7 },
        grain: { intensity: 0.014 },
      },
    },
  ],
  controls: [
    {
      kind: 'slider',
      entry: 'swells',
      path: 'sharpness',
      label: 'Sharpness',
      min: 0,
      max: 1,
      step: 0.01,
    },
    // Keep even the tallest crests below the dune camera at altitude 1.5.
    {
      kind: 'slider',
      entry: 'swells',
      path: 'relief',
      label: 'Relief',
      min: 0,
      max: 1.4,
      step: 0.01,
    },
    {
      kind: 'slider',
      entry: 'swells',
      path: 'lightHeight',
      label: 'Light height',
      min: 0,
      max: 90,
      step: 0.5,
    },
    {
      kind: 'slider',
      entry: 'swells',
      path: 'glideSpeed',
      label: 'Glide speed',
      min: -2,
      max: 2,
      step: 0.01,
    },
    { kind: 'slider', entry: 'swells', path: 'haze', label: 'Haze', min: 0, max: 0.2, step: 0.001 },
  ],
});
