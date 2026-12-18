'use client';

import { useState } from 'react';

import {
  CursorTrail,
  type CursorTrailProps,
  FractalNoise,
  type FractalNoiseProps,
  LedWall,
  type LedWallProps,
  PaletteMap,
  type PaletteMapProps,
  ShaderScene,
} from '@camp-dev/shaders';

interface StackProps {
  field: FractalNoiseProps;
  trail: CursorTrailProps;
  palette: PaletteMapProps;
  wall: LedWallProps;
}

interface Preset {
  name: string;
  backdrop?: string;
  props: { [Id in keyof StackProps]?: Partial<StackProps[Id]> };
}

const STACK_PROPS: StackProps = {
  field: {
    angle: 30,
    balance: 0.5,
    contrast: 1.75,
    detail: 0.45,
    octaves: 6,
    scale: 5,
    speed: 0.05,
    stops: [{ color: 'oklch(0 0 0)' }, { color: 'oklch(1 0 0)' }],
    stretch: 3,
  },
  trail: { decay: 0.5, grow: 0.75, hold: true, intensity: 1, radius: 0.1 },
  palette: {
    colors: [
      'oklch(0.99 0 0)',
      'oklch(0.26 0.039 271)',
      'oklch(0.54 0.18 270)',
      'oklch(0.82 0.158 85)',
      'oklch(0.92 0.215 120)',
      'oklch(0.61 0.195 31)',
    ],
    pixelSize: 8,
    spread: 1,
  },
  wall: { bleed: 0, dotSize: 7, flicker: 0, spacing: 8, swell: 0 },
};

const DEFAULT_PRESET: Preset = { name: 'Thermal', backdrop: '#fff', props: {} };

const PRESETS: Preset[] = [
  DEFAULT_PRESET,
  {
    name: 'Infrared',
    backdrop: '#000',
    props: {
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
    },
  },
  {
    name: 'Newsprint',
    backdrop: '#fff',
    props: {
      palette: {
        colors: ['oklch(0.99 0 0)', 'oklch(0.80 0 0)', 'oklch(0.50 0 0)', 'oklch(0.18 0 0)'],
        pixelSize: 6,
      },
      wall: { dotSize: 5, spacing: 6 },
    },
  },
  {
    name: 'Risograph',
    backdrop: '#fff',
    props: {
      palette: {
        colors: [
          'oklch(0.97 0.01 90)',
          'oklch(0.45 0.17 265)',
          'oklch(0.68 0.24 0)',
          'oklch(0.88 0.17 95)',
        ],
      },
    },
  },
];

const resolve = ({ props }: Preset): StackProps => ({
  field: { ...STACK_PROPS.field, ...props.field },
  trail: { ...STACK_PROPS.trail, ...props.trail },
  palette: { ...STACK_PROPS.palette, ...props.palette },
  wall: { ...STACK_PROPS.wall, ...props.wall },
});

const ENTRY_IDS: Array<keyof StackProps> = ['field', 'trail', 'palette', 'wall'];

const TOOLBAR_STYLE = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 16,
  marginBottom: 16,
  color: '#000',
  font: '13px ui-monospace, monospace',
} as const;

export default function RoughScene() {
  const [preset, setPreset] = useState(DEFAULT_PRESET);
  const [hidden, setHidden] = useState<ReadonlySet<keyof StackProps>>(new Set());
  const { field, trail, palette, wall } = resolve(preset);
  const shows = (id: keyof StackProps) => !hidden.has(id);
  const toggle = (id: keyof StackProps) =>
    setHidden((current) => {
      const next = new Set(current);

      if (!next.delete(id)) next.add(id);

      return next;
    });

  return (
    <div style={{ padding: 24, background: '#888', minHeight: '100vh' }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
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
          background: preset.backdrop,
        }}
      >
        <ShaderScene key={ENTRY_IDS.filter(shows).join(' ')}>
          {shows('field') && <FractalNoise {...field} />}
          {shows('trail') && <CursorTrail {...trail} />}
          {shows('palette') && <PaletteMap {...palette} />}
          {shows('wall') && <LedWall {...wall} />}
        </ShaderScene>
      </div>
    </div>
  );
}
