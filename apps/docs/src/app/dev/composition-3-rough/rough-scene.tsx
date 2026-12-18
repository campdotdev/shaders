'use client';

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

const TILT = 4;
const FIELD_OF_VIEW = 32;
const HALF_VIEW_TAN = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
const HORIZON_Y = 0.5 - (0.5 * Math.tan((TILT * Math.PI) / 180)) / HALF_VIEW_TAN;

const LIGHT_ANGLE = 10;
const ASPECT = 1636 / 696;
const SUN_X = 0.5 + (0.5 * Math.tan((LIGHT_ANGLE * Math.PI) / 180)) / (HALF_VIEW_TAN * ASPECT);

const HORIZON_COLOR = 'oklch(0.80 0.13 50)';

const STACK_PROPS: StackProps = {
  sky: {
    angle: 90,
    stops: [
      { color: HORIZON_COLOR, position: 1 - HORIZON_Y },
      { color: 'oklch(0.64 0.15 15)', position: 0.82 },
      { color: 'oklch(0.42 0.14 300)', position: 1 },
    ],
  },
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
  bloom: { strength: 0.3, threshold: 0.7 },
  grain: { intensity: 0.06 },
};

const DEFAULT_PRESET: Preset = { name: 'Dusk', props: {} };

const WHITE_SANDS_HORIZON_COLOR = 'oklch(0.71 0.10 248)';

const SILK_HORIZON_COLOR = 'oklch(0.30 0.13 310)';
const SILK_SKY_COLOR = 'oklch(0.14 0.05 285)';

const EMBER_HAZE = 'oklch(0.245 0.096 26)';
const EMBER_STOPS = [
  { color: EMBER_HAZE, position: 0 },
  { color: 'oklch(0.085 0.018 330)', position: 1 },
];

const PRESETS: Preset[] = [
  DEFAULT_PRESET,
  {
    name: 'White sands',
    props: {
      sky: {
        stops: [
          { color: 'oklch(0.88 0.04 235)', position: 1 - HORIZON_Y },
          { color: 'oklch(0.66 0.11 250)', position: 1 },
        ],
      },
      glow: {
        center: [SUN_X, 0],
        radius: 0.28,
        stops: [
          { color: 'oklch(0.87 0.05 238)', position: 0 },
          { color: 'oklch(0.78 0.085 244)', position: 0.45 },
          { color: WHITE_SANDS_HORIZON_COLOR, position: 1 },
        ],
      },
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
      bloom: { threshold: 1.2 },
    },
  },
  {
    name: 'Silk',
    props: {
      sky: {
        stops: [
          { color: SILK_HORIZON_COLOR, position: 1 - HORIZON_Y },
          { color: SILK_SKY_COLOR, position: 1 },
        ],
      },
      glow: {
        stops: [
          { color: 'oklch(0.70 0.17 345)', position: 0 },
          { color: 'oklch(0.48 0.19 325)', position: 0.2 },
          { color: SILK_HORIZON_COLOR, position: 0.55 },
          { color: SILK_SKY_COLOR, position: 1 },
        ],
      },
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
      bloom: { strength: 0 },
      grain: { intensity: 0.014 },
    },
  },
  {
    name: 'Ember',
    props: {
      sky: { stops: EMBER_STOPS },
      glow: { stops: EMBER_STOPS },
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
      bloom: { strength: 1, threshold: 0.08 },
      grain: { intensity: 0.003 },
    },
  },
];

const resolve = ({ props }: Preset): StackProps => ({
  sky: { ...STACK_PROPS.sky, ...props.sky },
  glow: { ...STACK_PROPS.glow, ...props.glow },
  swells: { ...STACK_PROPS.swells, ...props.swells },
  bloom: { ...STACK_PROPS.bloom, ...props.bloom },
  grain: { ...STACK_PROPS.grain, ...props.grain },
});

const PAGE_PARAMS = new Set(['dpr', 'fps', 'preset']);

const presetSlug = ({ name }: Preset) => name.toLowerCase().replaceAll(' ', '-');

function initialPreset(): Preset {
  const slug = new URLSearchParams(window.location.search).get('preset');

  return PRESETS.find((preset) => presetSlug(preset) === slug) ?? DEFAULT_PRESET;
}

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

function pageNumber(name: string): number | undefined {
  const value = Number(new URLSearchParams(window.location.search).get(name));

  return Number.isFinite(value) && value > 0 ? value : undefined;
}

const ENTRY_IDS: Array<keyof StackProps> = ['sky', 'glow', 'swells', 'bloom', 'grain'];

const TOOLBAR_STYLE = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 16,
  marginBottom: 16,
  color: '#000',
  font: '13px ui-monospace, monospace',
} as const;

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
