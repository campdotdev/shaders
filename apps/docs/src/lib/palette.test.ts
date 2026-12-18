import { linearSrgbToOklch, oklchInGamut, parseColorString } from '@camp-dev/shaders/color';
import { describe, expect, it } from 'vitest';

import { INITIAL as auroraParams } from '../app/components/aurora/params';
import { INITIAL as dotFieldParams } from '../app/components/dot-field/params';
import { INITIAL as linearGradientParams } from '../app/components/linear-gradient/params';
import { INITIAL as meshGradientParams } from '../app/components/mesh-gradient/params';
import { INITIAL as simplexNoiseParams } from '../app/components/simplex-noise/params';
import { INITIAL as vignetteParams } from '../app/components/vignette/params';
import { INITIAL as waveLinesParams } from '../app/components/wave-lines/params';
import { getComponentDefaults } from '../content/props';
import { palette, paletteOklch } from './palette';

function flattenPalette(
  colors: Record<string, string | readonly string[]>,
): Array<{ label: string; value: string }> {
  const entries: Array<{ label: string; value: string }> = [];

  for (const [name, group] of Object.entries(colors)) {
    if (typeof group === 'string') {
      entries.push({ label: name, value: group });
    } else {
      group.forEach((value, index) => entries.push({ label: `${name}[${index}]`, value }));
    }
  }

  return entries;
}

function componentsOf(value: string): { lightness: number; chroma: number; hue: number } {
  const [lightness, chroma, hue] = linearSrgbToOklch(...parseColorString(value));

  return { lightness, chroma, hue };
}

function flattenDemoColors(): Array<{ label: string; value: string }> {
  const entries: Array<{ label: string; value: string }> = [];

  auroraParams.stops.forEach(({ color }, index) => {
    entries.push({ label: `aurora stops[${index}]`, value: color });
  });

  entries.push({ label: 'dot-field color', value: dotFieldParams.color });

  linearGradientParams.stops.forEach(({ color }, index) => {
    entries.push({ label: `linear-gradient stops[${index}]`, value: color });
  });

  meshGradientParams.palettes.forEach((colors, paletteIndex) => {
    colors.forEach((color, index) => {
      entries.push({ label: `mesh-gradient palettes[${paletteIndex}][${index}]`, value: color });
    });
  });

  simplexNoiseParams.stops.forEach(({ color }, index) => {
    entries.push({ label: `simplex-noise stops[${index}]`, value: color });
  });

  entries.push({ label: 'vignette color', value: vignetteParams.color });

  waveLinesParams.lines.forEach((line, lineIndex) => {
    line.color.forEach((color, stopIndex) => {
      entries.push({
        label: `wave-lines lines[${lineIndex}].color[${stopIndex}]`,
        value: color,
      });
    });
  });

  return entries;
}

const ACCENT_NAMES = [
  'red',
  'orange',
  'amber',
  'lime',
  'green',
  'teal',
  'cyan',
  'sky',
  'blue',
  'violet',
  'purple',
  'magenta',
] as const;

const ACCENT_HUES: Record<(typeof ACCENT_NAMES)[number], number> = {
  red: 25,
  orange: 55,
  amber: 85,
  lime: 120,
  green: 145.897,
  teal: 175,
  cyan: 205,
  sky: 235,
  blue: 265.847,
  violet: 293.328,
  purple: 320,
  magenta: 343.895,
};

describe('brand palette', () => {
  it('keeps every color inside Display-P3', () => {
    const outside = flattenPalette(paletteOklch).filter(({ value }) => {
      const { lightness, chroma, hue } = componentsOf(value);

      return !oklchInGamut(lightness, chroma, hue, 'p3');
    });

    expect(outside.map((entry) => `${entry.label} ${entry.value}`)).toEqual([]);
  });

  it('keeps every demo params color inside Display-P3', () => {
    const outside = flattenDemoColors().filter(({ value }) => {
      const { lightness, chroma, hue } = componentsOf(value);

      return !oklchInGamut(lightness, chroma, hue, 'p3');
    });

    expect(outside.map((entry) => `${entry.label} ${entry.value}`)).toEqual([]);
  });

  it('keeps each hex form on the same lightness and hue as its oklch form', () => {
    const drifted: string[] = [];
    const wideGamut = new Map(
      flattenPalette(paletteOklch).map(({ label, value }) => [label, value]),
    );

    for (const { label, value } of flattenPalette(palette)) {
      const oklch = wideGamut.get(label);

      if (oklch === undefined) throw new Error(`Missing OKLCH color for ${label}`);
      const fromHex = componentsOf(value);
      const fromOklch = componentsOf(oklch);

      if (Math.abs(fromHex.lightness - fromOklch.lightness) > 0.005) {
        drifted.push(`${label} lightness`);
      }

      if (fromHex.chroma > 0.015 && fromOklch.chroma > 0.015) {
        const gap = Math.abs(fromHex.hue - fromOklch.hue);
        const tolerance = fromOklch.lightness <= 0.3 ? 5 : 3;

        if (Math.min(gap, 360 - gap) > tolerance) {
          drifted.push(`${label} hue`);
        }
      }
    }

    expect(drifted).toEqual([]);
  });

  it('keeps gray free of any tint', () => {
    const tinted = paletteOklch.gray.filter((value) => componentsOf(value).chroma > 0.0005);

    expect(tinted).toEqual([]);
  });

  it('holds moss on the brand hue wherever it carries tint', () => {
    const offHue = paletteOklch.moss.filter((value) => {
      const { chroma, hue } = componentsOf(value);

      return chroma > 0.0005 && Math.abs(hue - 120) > 0.5;
    });

    expect(offHue).toEqual([]);
  });

  it("holds every accent step on its scale's declared hue", () => {
    const offHue: string[] = [];

    for (const name of ACCENT_NAMES) {
      const angle = ACCENT_HUES[name];

      paletteOklch[name].forEach((value, index) => {
        const { chroma, hue } = componentsOf(value);

        if (chroma <= 0.0005) {
          return;
        }

        const gap = Math.abs(hue - angle);

        if (Math.min(gap, 360 - gap) > 0.01) {
          offHue.push(`${name}[${index}]`);
        }
      });
    }

    expect(offHue).toEqual([]);
  });

  it('gives both neutral scales the same lightness ladder', () => {
    const lightnessOf = (value: string) => componentsOf(value).lightness.toFixed(3);

    expect(paletteOklch.moss.map(lightnessOf)).toEqual(paletteOklch.gray.map(lightnessOf));
  });

  it('puts every accent on the shared neutral ladder', () => {
    const lightnessOf = (value: string) => componentsOf(value).lightness.toFixed(3);
    const ladder = paletteOklch.gray.map(lightnessOf);

    for (const name of ACCENT_NAMES) {
      expect(paletteOklch[name].map(lightnessOf), name).toEqual(ladder);
    }
  });

  it('raises each accent chroma monotonically to its peak rung', () => {
    const breaks: string[] = [];

    for (const name of ACCENT_NAMES) {
      const chromas = paletteOklch[name].map((value) => componentsOf(value).chroma);
      const peak = chromas.indexOf(Math.max(...chromas));

      for (let rung = 1; rung <= peak; rung += 1) {
        if ((chromas[rung] ?? 0) <= (chromas[rung - 1] ?? 0)) {
          breaks.push(`${name}[${rung}]`);
        }
      }
    }

    expect(breaks).toEqual([]);
  });

  it('keeps component defaults in sync with the brand palette', async () => {
    const { green, teal, sky, magenta, violet, purple, blue, red, orange, amber, cyan } =
      paletteOklch;
    const noise = [sky[1], blue[4], violet[6], purple[9], magenta[11]];
    const radial = [magenta[9], purple[6], blue[3]];
    const stops = {
      aurora: [green[10], teal[9], sky[9], magenta[8]],
      blobs: [blue[2], blue[4], violet[6], purple[9]],
      'conic-gradient': [...radial, magenta[9]],
      'fractal-noise': noise,
      'linear-gradient': [violet[8], purple[6], magenta[4]],
      'liquid-gradient': [blue[3], violet[6], purple[9]],
      'radial-gradient': radial,
      'simplex-noise': noise,
      voronoi: noise.slice(0, 4),
    };

    for (const [slug, colors] of Object.entries(stops)) {
      const defaults = await getComponentDefaults(slug);

      expect(defaults.stops, slug).toMatchObject(colors.map((color) => ({ color })));
    }

    const mesh = await getComponentDefaults('mesh-gradient');
    const waves = await getComponentDefaults('wave-lines');

    expect(mesh.palettes).toEqual([
      [teal[10], green[8], sky[6], blue[4]],
      [amber[10], orange[9], red[7], magenta[5]],
    ]);
    expect(waves.lines).toMatchObject([
      { color: [sky[10], cyan[10]] },
      { color: [blue[9], sky[9]] },
      { color: [blue[8], sky[8]] },
      { color: [violet[7], blue[7]] },
      { color: [violet[6], blue[6]] },
      { color: [purple[5], violet[5]] },
      { color: [purple[4], violet[4]] },
      { color: [magenta[3], purple[3]] },
    ]);
  });
});
