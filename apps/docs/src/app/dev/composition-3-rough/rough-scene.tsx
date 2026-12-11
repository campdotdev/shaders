'use client';

// Hand-written scene that tests composition 3's direction, dunes at dusk
// (SHA-317): a camera glides over sand toward a low sun, from existing
// Sources and Effects only. This is the Dusk preset, at the homepage hero's
// 1636 by 696 CSS pixel proportions, the size the Gallery's GPU budget is
// measured at. Each place the stack falls short is a sub-issue of SHA-317.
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

// Shaped like a composition document's stack, keyed by entry id, in the
// brief's order: the sky, the sun's glow, the surface, the bloom, then the
// grain.
interface StackProps {
  sky: LinearGradientProps;
  glow: RadialGradientProps;
  swells: SwellsProps;
  bloom: BloomProps;
  grain: GrainProps;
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

// The query string tunes the scene, to find what a setting costs. `?dpr=2`
// caps the pixel ratio, as the benchmark routes do, and `?fps=60` caps the
// frame rate. Every other `?name=number` pair is a prop override. The
// horizon and the sun's position don't follow an override of `tilt`,
// `fieldOfView`, or `lightAngle`.
const PAGE_PARAMS = new Set(['dpr', 'fps']);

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
  const [hidden, setHidden] = useState<ReadonlySet<keyof StackProps>>(new Set());
  const [overrides] = useState(propOverrides);
  const [maxDPR] = useState(() => pageNumber('dpr'));
  const [maxFPS] = useState(() => pageNumber('fps'));
  const { sky, glow, grain } = STACK_PROPS;
  const swells = { ...STACK_PROPS.swells, ...overrides.swells };
  const bloom = { ...STACK_PROPS.bloom, ...overrides.bloom };
  const shows = (id: keyof StackProps) => !hidden.has(id);
  const toggle = (id: keyof StackProps) =>
    setHidden((current) => {
      const next = new Set(current);

      if (!next.delete(id)) next.add(id);

      return next;
    });

  return (
    <div style={{ padding: 24, background: '#888', minHeight: '100vh' }}>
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
