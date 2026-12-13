'use client';

// Hand-written scene that tests composition 3's direction, dunes at dusk
// (SHA-317): a camera glides over sand toward a low sun, from existing
// Sources and Effects only. Dusk (the default), White sands, Silk, and
// Ember share the homepage hero's 1636 by 696 CSS pixel proportions.
import { useState } from 'react';

import {
  Bloom,
  type BloomProps,
  Grain,
  type GrainProps,
  LinearGradient,
  type LinearGradientProps,
  RadialGradient,
  type RadialGradientProps,
  ShaderMonitor,
  ShaderScene,
  Swells,
  type SwellsProps,
} from '@camp-dev/shaders';

// Shaped like a composition document's stack and presets, keyed by entry id,
// in the brief's order: the sky, the sun's glow, the surface, the bloom, then
// the grain.
interface StackProps {
  sky: LinearGradientProps;
  glow: RadialGradientProps;
  swells: SwellsProps;
  bloom: BloomProps;
  grain: GrainProps;
}

interface Preset {
  name: string;
  props: { [Id in keyof StackProps]?: Partial<StackProps[Id]> };
}

// ---------------------------------------------
// Where the horizon and the sun sit on the canvas
// ---------------------------------------------
// Swells' camera looks TILT degrees below the horizon and sees FIELD_OF_VIEW
// degrees from the canvas's bottom to its top. The horizon sits above the
// canvas's middle by tan(tilt) / tan(fieldOfView / 2) half heights, so at a
// tilt of 4 and a view of 32 degrees it is 0.378 of the way down from the
// top. Swells' default tilt of 12 puts it at 0.13 and leaves the sky a thin
// strip, so the camera looks up from there to give the sunset room.
const TILT = 4;
const FIELD_OF_VIEW = 32;
const HALF_VIEW_TAN = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
const HORIZON_Y = 0.5 - (0.5 * Math.tan((TILT * Math.PI) / 180)) / HALF_VIEW_TAN;

// The light sits LIGHT_ANGLE degrees right of straight ahead, near 0, so
// the camera looks into it, but far enough off that the shadows fall at a
// slant and not straight at the viewer. The glow sits where a light at that
// angle crosses the horizon. The canvas shows tan(fieldOfView / 2) times its
// aspect to either side, and tan(lightAngle) over that is how far right of
// the middle the light is, in half widths: 0.63 across at 10 degrees.
const LIGHT_ANGLE = 10;
const ASPECT = 1636 / 696;
const SUN_X = 0.5 + (0.5 * Math.tan((LIGHT_ANGLE * Math.PI) / 180)) / (HALF_VIEW_TAN * ASPECT);

// The LinearGradient's color at the horizon. Swells' far ground turns to it
// before it fades out. The opaque glow covers the LinearGradient (SHA-365),
// so the sky on screen at the horizon is the glow's ramp, which matches
// this color only part of the way out from the sun.
const HORIZON_COLOR = 'oklch(0.80 0.13 50)';

// ---------------------------------------------
// The stack's props
// ---------------------------------------------
// Every other preset overrides parts of Dusk, the default.
const STACK_PROPS: StackProps = {
  // Peach at the horizon, through rose, to violet at the top. A sunset
  // spans more hue than the site's 60 degree guide for a gradient. An angle of
  // 90 runs the stops from the canvas's bottom to its top, so a position is
  // a height: the first stop sits on the horizon and holds below it, where
  // Swells covers the sky.
  sky: {
    angle: 90,
    stops: [
      { color: HORIZON_COLOR, position: 1 - HORIZON_Y },
      { color: 'oklch(0.64 0.15 15)', position: 0.82 },
      { color: 'oklch(0.42 0.14 300)', position: 1 },
    ],
  },
  // The sun's glow, centered on the horizon. RadialGradient is opaque, so
  // it can't fade to transparent over the sky (a gap in SHA-317's brief),
  // and its outer stops stay close to the sky's colors instead. stretch 3.5
  // squashes the circle into a wide ellipse, so the bands lie along the
  // horizon. At radius 0.5 the ramp is most of the way to its last stop at
  // the canvas's top corners.
  glow: {
    center: [SUN_X, HORIZON_Y],
    radius: 0.5,
    stops: [
      { color: 'oklch(0.94 0.10 88)', position: 0 },
      { color: 'oklch(0.84 0.13 62)', position: 0.16 },
      { color: 'oklch(0.66 0.15 18)', position: 0.5 },
      { color: 'oklch(0.42 0.14 300)', position: 1 },
    ],
    stretch: 3.5,
  },
  // Sharp dunes that stay in place, in warm sand with plum shadows. The low
  // light ahead of the camera rakes back across them, so each crest casts a
  // long shadow toward the viewer, and skylight and rimGlow keep the shaded
  // faces readable. sheen is low, because dry sand is matte. The camera
  // sways up to 0.6 terrain units toward the pointer.
  swells: {
    color: 'oklch(0.80 0.12 65)',
    fieldOfView: FIELD_OF_VIEW,
    glintSize: 0.02,
    glints: 0.6,
    hazeColor: HORIZON_COLOR,
    lightAngle: LIGHT_ANGLE,
    lightHeight: 3,
    parallax: 0.6,
    parallaxCenter: 'cursor',
    rimGlow: 0.6,
    shadowColor: 'oklch(0.34 0.09 320)',
    shadows: 0.85,
    sharpness: 0.9,
    sheen: 0.15,
    sheenColor: 'oklch(0.95 0.07 80)',
    skylight: 0.6,
    swellSpeed: 0,
    tilt: TILT,
  },
  // Light spills from the bright parts of the image, here the sun's glow
  // and the lit crests. Bloom's defaults washed the sky out, so only the
  // brightest parts glow (threshold 0.7 against 0.3), and under half as
  // much of the glow is added back (strength 0.3 against 0.7).
  bloom: { strength: 0.3, threshold: 0.7 },
  // A little film grain, under half the default strength, to break up
  // banding in the sky's long ramps.
  grain: { intensity: 0.06 },
};

// ---------------------------------------------
// Presets
// ---------------------------------------------
const DEFAULT_PRESET: Preset = { name: 'Dusk', props: {} };

// The color on screen at White sands' horizon: the glow's last stop, which
// fills the sky outside the wash. Swells' far ground turns to it, as Dusk's
// turns to HORIZON_COLOR.
const WHITE_SANDS_HORIZON_COLOR = 'oklch(0.71 0.10 248)';

// Silk's violet backdrop shows through as the haze clears during the intro.
const SILK_HORIZON_COLOR = 'oklch(0.30 0.13 310)';
const SILK_SKY_COLOR = 'oklch(0.14 0.05 285)';

// The same dark red fills both gradients at their first stop and tints
// the surface while the intro clears.
const EMBER_HAZE = 'oklch(0.245 0.096 26)';
const EMBER_STOPS = [
  { color: EMBER_HAZE, position: 0 },
  { color: 'oklch(0.085 0.018 330)', position: 1 },
];

const PRESETS: Preset[] = [
  DEFAULT_PRESET,
  {
    // The same still dunes at midday: pale gypsum sand under a high light,
    // with short blue shadows.
    name: 'White sands',
    props: {
      // The sky a glow that fades to transparent would sit over (SHA-365):
      // pale at the horizon, deepening to the top. The opaque glow hides it,
      // and switching the glow off shows it.
      sky: {
        stops: [
          { color: 'oklch(0.88 0.04 235)', position: 1 - HORIZON_Y },
          { color: 'oklch(0.66 0.11 250)', position: 1 },
        ],
      },
      // The sun is far above the canvas's top edge, so only the wash around
      // it shows. The glow's center sits on the top edge, at the light's
      // angle, and the ramp ends at radius 0.28, just short of the horizon
      // below the center. Everything past it is the last stop, so the whole
      // horizon is one color and hazeColor can match it. The stops sit
      // closer in lightness than the site's 0.10 guide, to keep the wash
      // faint.
      glow: {
        center: [SUN_X, 0],
        radius: 0.28,
        stops: [
          { color: 'oklch(0.87 0.05 238)', position: 0 },
          { color: 'oklch(0.78 0.085 244)', position: 0.45 },
          { color: WHITE_SANDS_HORIZON_COLOR, position: 1 },
        ],
      },
      // A light 45 degrees up reaches both faces of most dunes, so the
      // shadows are short. The shaded faces are a light blue-gray, because
      // bright sand bounces light into its own shade, and the warm sand
      // color keeps the scene from reading as snow. glints rises, for
      // gypsum's sparkle, and rimGlow drops, because no low sun backlights
      // the crests.
      swells: {
        color: 'oklch(0.96 0.035 88)',
        glintSize: 0.02,
        glints: 0.8,
        hazeColor: WHITE_SANDS_HORIZON_COLOR,
        lightHeight: 45,
        rimGlow: 0.2,
        shadowColor: 'oklch(0.64 0.05 262)',
        shadows: 0.7,
        sheen: 0.1,
        sheenColor: 'oklch(0.99 0.01 95)',
        skylight: 0.6,
        swellSpeed: 0,
      },
      // Bloom adds light, and this scene is already near white. At Dusk's
      // threshold of 0.7, and still at 0.95, the lit sand blooms, clips to
      // white, and turns the wash into a hot spot. Light fades in from half
      // the threshold, so at 1.2 the lit sand still blooms a little, and
      // nothing clips.
      bloom: { threshold: 1.2 },
    },
  },
  {
    name: 'Silk',
    props: {
      // A dark violet sky, a little lighter at the horizon. The opaque glow
      // hides it (SHA-365), and its outer stops repeat these colors.
      sky: {
        stops: [
          { color: SILK_HORIZON_COLOR, position: 1 - HORIZON_Y },
          { color: SILK_SKY_COLOR, position: 1 },
        ],
      },
      // Keep the glow dim where the backdrop shows through.
      glow: {
        stops: [
          { color: 'oklch(0.70 0.17 345)', position: 0 },
          { color: 'oklch(0.48 0.19 325)', position: 0.2 },
          { color: SILK_HORIZON_COLOR, position: 0.55 },
          { color: SILK_SKY_COLOR, position: 1 },
        ],
      },
      // The 48-degree tilt keeps the horizon above the 32-degree view.
      // With both kinds of travel stopped, a gust lifts the folds in place.
      // A slight sideways sway still follows the pointer.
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
        hazeColor: SILK_HORIZON_COLOR,
        lightAngle: 10,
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
      // The sheen supplies the highlight. To compare Silk with Bloom,
      // open `/dev/composition-3-rough?preset=silk&bloom.strength=0.08`.
      bloom: { strength: 0 },
      grain: { intensity: 0.014 },
    },
  },
  {
    name: 'Ember',
    props: {
      sky: { stops: EMBER_STOPS },
      glow: { stops: EMBER_STOPS },
      // The horizon stays above the frame. A low light picks out the crests in
      // orange, and very little skylight reaches the dark faces below.
      swells: {
        altitude: 3.35,
        angle: 48,
        billow: 0.9,
        billowSpeed: 0.09,
        color: 'oklch(0.64 0.249 29)',
        gather: 0.93,
        glideSpeed: 0.06,
        glintSize: 0.02,
        glints: 0,
        haze: 0.017,
        hazeColor: EMBER_HAZE,
        lightHeight: 1,
        parallax: 0.18,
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
      // The low threshold lets the red slopes glow as well as the hot tips.
      bloom: { strength: 1, threshold: 0.08 },
      grain: { intensity: 0.003 },
    },
  },
];

// Loading a preset starts from the stack's props and applies its override, the
// rule composition presets follow, so every preset is complete.
const resolve = ({ props }: Preset): StackProps => ({
  sky: { ...STACK_PROPS.sky, ...props.sky },
  glow: { ...STACK_PROPS.glow, ...props.glow },
  swells: { ...STACK_PROPS.swells, ...props.swells },
  bloom: { ...STACK_PROPS.bloom, ...props.bloom },
  grain: { ...STACK_PROPS.grain, ...props.grain },
});

// ---------------------------------------------
// The query string
// ---------------------------------------------
// The query string tunes the scene, to find what a setting costs. `?dpr=2`
// caps the pixel ratio, as the benchmark routes do, and `?fps=60` caps the
// frame rate. `?preset=white-sands` starts on that preset. Every other
// `?name=number` pair is a prop override, applied over whichever preset is
// selected. The horizon and the sun's position don't follow an override of
// `tilt`, `fieldOfView`, or `lightAngle`.
const PAGE_PARAMS = new Set(['dpr', 'fps', 'preset']);

/** A preset's name as the query string spells it: "White sands" is `white-sands`. */
const presetSlug = ({ name }: Preset) => name.toLowerCase().replaceAll(' ', '-');

/** The preset `?preset=` names, or Dusk when it is absent or names none. */
function initialPreset(): Preset {
  const slug = new URLSearchParams(window.location.search).get('preset');

  return PRESETS.find((preset) => presetSlug(preset) === slug) ?? DEFAULT_PRESET;
}

/**
 * The props the query string overrides, keyed by entry id. A bare name is a
 * Swells prop, so `?shadows=0` reads as `{ swells: { shadows: 0 } }`, and
 * `?bloom.strength=0.4` reads as `{ bloom: { strength: 0.4 } }`. The scene
 * reads the `swells` and `bloom` entries, and a name neither has does
 * nothing.
 */
function propOverrides(): Record<string, Record<string, number>> {
  const overrides: Record<string, Record<string, number>> = {};

  for (const [name, raw] of new URLSearchParams(window.location.search)) {
    if (PAGE_PARAMS.has(name) || raw === '' || !Number.isFinite(Number(raw))) continue;

    const dot = name.indexOf('.');
    const id = dot === -1 ? 'swells' : name.slice(0, dot);
    const prop = name.slice(dot + 1);

    overrides[id] = { ...overrides[id], [prop]: Number(raw) };
  }

  return overrides;
}

/**
 * A page parameter that is a number above 0, such as `?dpr=2`, or none when it
 * is absent or anything else. A pixel ratio of 0 or less would leave the
 * renderer nothing to draw into.
 */
function pageNumber(name: string): number | undefined {
  const value = Number(new URLSearchParams(window.location.search).get(name));

  return Number.isFinite(value) && value > 0 ? value : undefined;
}

// ---------------------------------------------
// The toolbar
// ---------------------------------------------
// Entry ids in stack order, for the checkboxes that switch an entry off to
// show what it adds. Bloom is one of the brief's two optional Effects, and
// the author kept it. The other, HeatShimmer, is out: at a strength low
// enough to suit the scene, it didn't show.
const ENTRY_IDS: Array<keyof StackProps> = ['sky', 'glow', 'swells', 'bloom', 'grain'];

const TOOLBAR_STYLE = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 16,
  marginBottom: 16,
  color: '#000',
  font: '13px ui-monospace, monospace',
} as const;

// ---------------------------------------------
// Scene
// ---------------------------------------------
export default function RoughScene() {
  const [preset, setPreset] = useState(initialPreset);
  const [hidden, setHidden] = useState<ReadonlySet<keyof StackProps>>(new Set());
  const [overrides] = useState(propOverrides);
  const [maxDPR] = useState(() => pageNumber('dpr'));
  const [maxFPS] = useState(() => pageNumber('fps'));
  const stack = resolve(preset);
  const { sky, glow, grain } = stack;
  const swells = { ...stack.swells, ...overrides.swells };
  const bloom = { ...stack.bloom, ...overrides.bloom };
  const shows = (id: keyof StackProps) => !hidden.has(id);
  const toggle = (id: keyof StackProps) =>
    setHidden((current) => {
      const next = new Set(current);

      if (!next.delete(id)) next.add(id);

      return next;
    });

  return (
    <div style={{ padding: 24, background: '#888', minHeight: '100vh' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {PRESETS.map((candidate) => (
          <button
            aria-pressed={candidate === preset}
            key={candidate.name}
            onClick={() => setPreset(candidate)}
            style={{
              padding: '6px 12px',
              border: '1px solid #444',
              borderRadius: 6,
              background: candidate === preset ? '#fff' : '#111',
              color: candidate === preset ? '#000' : '#fff',
              font: '13px ui-monospace, monospace',
            }}
            type="button"
          >
            {candidate.name}
          </button>
        ))}
      </div>
      <div style={TOOLBAR_STYLE}>
        {ENTRY_IDS.map((id) => (
          <label key={id} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input checked={shows(id)} onChange={() => toggle(id)} type="checkbox" />
            {id}
          </label>
        ))}
      </div>
      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 1636,
          aspectRatio: '1636 / 696',
          background: '#000',
        }}
      >
        {/* Sources and Effects stack in mount order, so an entry switched
            back on would land on top. A new key remounts the scene in stack
            order, which also replays Swells' intro. */}
        <ShaderScene key={ENTRY_IDS.filter(shows).join(' ')} maxDPR={maxDPR} maxFPS={maxFPS}>
          {shows('sky') && <LinearGradient {...sky} />}
          {shows('glow') && <RadialGradient {...glow} />}
          {shows('swells') && <Swells {...swells} />}
          {shows('bloom') && <Bloom {...bloom} />}
          {shows('grain') && <Grain {...grain} />}
          <ShaderMonitor anchor="top-left" />
        </ShaderScene>
      </div>
    </div>
  );
}
