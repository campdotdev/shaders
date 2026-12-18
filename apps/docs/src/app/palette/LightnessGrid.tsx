'use client';

import { linearSrgbToOklch, parseColorString } from '@camp-dev/shaders/color';

import { palette, paletteOklch } from '@/lib/palette';

import { swatchBorder } from './swatch-border';

const AXIS_MIN = 0.15;
const AXIS_MAX = 0.95;

function lightnessOf(value: string): number {
  return linearSrgbToOklch(...parseColorString(value))[0];
}

function hueOf(value: string): number {
  return linearSrgbToOklch(...parseColorString(value))[2];
}

function roundedHue(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function axisPosition(lightness: number): number {
  const percent = ((lightness - AXIS_MIN) / (AXIS_MAX - AXIS_MIN)) * 100;

  return Math.max(0, Math.min(100, percent));
}

interface RowEntry {
  color: string;
  source: string;
  label: string;
}

interface Row {
  name: string;
  note: string;
  entries: RowEntry[];
}

function scaleRow(
  name: string,
  note: string,
  hexes: readonly string[],
  oklchs: readonly string[],
): Row {
  return {
    name,
    note,
    entries: hexes.map((color, index) => ({
      color,
      source: oklchs[index] ?? color,
      label: String(index),
    })),
  };
}

function accentRow(name: string, hexes: readonly string[], oklchs: readonly string[]): Row {
  return scaleRow(name, `h=${roundedHue(hueOf(oklchs[8] ?? ''))}`, hexes, oklchs);
}

const NEUTRAL_ROWS: Row[] = [
  scaleRow('gray', 'untinted · shaders', palette.gray, paletteOklch.gray),
  scaleRow('moss', 'h=120 · brand chrome', palette.moss, paletteOklch.moss),
];

const BRAND_ROWS: Row[] = [
  scaleRow('limeScale', 'h=120 · brand ramp', palette.limeScale, paletteOklch.limeScale),
];

const ACCENT_ROWS: Row[] = [
  accentRow('red', palette.red, paletteOklch.red),
  accentRow('orange', palette.orange, paletteOklch.orange),
  accentRow('amber', palette.amber, paletteOklch.amber),
  accentRow('lime', palette.lime, paletteOklch.lime),
  accentRow('green', palette.green, paletteOklch.green),
  accentRow('teal', palette.teal, paletteOklch.teal),
  accentRow('cyan', palette.cyan, paletteOklch.cyan),
  accentRow('sky', palette.sky, paletteOklch.sky),
  accentRow('blue', palette.blue, paletteOklch.blue),
  accentRow('violet', palette.violet, paletteOklch.violet),
  accentRow('purple', palette.purple, paletteOklch.purple),
  accentRow('magenta', palette.magenta, paletteOklch.magenta),
];

const TICKS = paletteOklch.gray.map(lightnessOf);

function GridRow({
  row,
  fg,
  subFg,
  border,
  bg,
}: {
  row: Row;
  fg: string;
  subFg: string;
  border: string;
  bg: 'dark' | 'light';
}) {
  return (
    <div
      style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 16, alignItems: 'center' }}
    >
      <div>
        <div style={{ fontSize: 13, fontWeight: 600, color: fg }}>{row.name}</div>
        <div style={{ fontFamily: 'ui-monospace, monospace', fontSize: 11, color: subFg }}>
          {row.note}
        </div>
      </div>
      <div style={{ position: 'relative', height: 40 }}>
        {TICKS.map((tick) => (
          <div
            key={`tick-${tick}`}
            style={{
              position: 'absolute',
              left: `${axisPosition(tick)}%`,
              top: 0,
              bottom: 0,
              width: 1,
              background: border,
            }}
          />
        ))}
        {row.entries.map((entry) => (
          <div
            key={`${row.name}-${entry.label}`}
            style={{
              position: 'absolute',
              left: `${axisPosition(lightnessOf(entry.source))}%`,
              transform: 'translateX(-50%)',
              top: 2,
              width: 30,
              height: 36,
              borderRadius: 4,
              background: entry.color,
              border: swatchBorder(bg),
            }}
            title={`${row.name} / ${entry.label} · ${entry.color} · ${entry.source}`}
          />
        ))}
      </div>
    </div>
  );
}

export function LightnessGrid({ bg }: { bg: 'dark' | 'light' }) {
  const fg = bg === 'dark' ? palette.white : palette.black;
  const subFg = bg === 'dark' ? palette.gray[7] : palette.gray[6];
  const border = bg === 'dark' ? palette.gray[2] : palette.gray[10];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {NEUTRAL_ROWS.map((row) => (
          <GridRow bg={bg} border={border} fg={fg} key={row.name} row={row} subFg={subFg} />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {BRAND_ROWS.map((row) => (
          <GridRow bg={bg} border={border} fg={fg} key={row.name} row={row} subFg={subFg} />
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {ACCENT_ROWS.map((row) => (
          <GridRow bg={bg} border={border} fg={fg} key={row.name} row={row} subFg={subFg} />
        ))}
      </div>
      <p style={{ color: subFg, fontSize: 12, margin: 0 }}>
        Vertical rules mark the twelve-step lightness ladder every scale except limeScale shares.
        Accents land exactly on it, which is the point — the same-numbered step of any two scales is
        the same brightness.
      </p>
    </div>
  );
}
