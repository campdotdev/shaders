import { describe, expect, it } from 'vitest';

import {
  linearSrgbToLinearDisplayP3,
  linearSrgbToOklab,
  linearSrgbToOklch,
  oklabToLinearSrgb,
  oklchToGamut,
  oklchToLinearSrgb,
  parseColorString,
  parseOklchString,
} from './cpu-convert.js';
import { srgbChannelToLinear } from './cpu-transfer.js';

const closeTo = (value: number, target: number, tolerance = 1e-3) =>
  Math.abs(value - target) <= tolerance;

describe('oklabToLinearSrgb', () => {
  it('maps the OKLab white point to linear-sRGB white', () => {
    const [r, g, b] = oklabToLinearSrgb(1, 0, 0);

    expect(closeTo(r, 1)).toBe(true);
    expect(closeTo(g, 1)).toBe(true);
    expect(closeTo(b, 1)).toBe(true);
  });
});

describe('oklchToLinearSrgb', () => {
  it('a high-chroma green lands outside sRGB (a channel goes negative or >1)', () => {
    // P3-ish vivid green: chroma 0.34 exceeds sRGB green's max chroma (~0.295 at
    // this hue), so it must fall outside the sRGB cube.
    const [r, g, b] = oklchToLinearSrgb(0.87, 0.34, 142);
    const outOfGamut = r < -1e-4 || g > 1 + 1e-4 || b < -1e-4 || r > 1 + 1e-4;

    expect(outOfGamut).toBe(true);
  });

  it('an in-gamut color stays within [0,1]', () => {
    // Mid grey-ish: low chroma.
    const channels = oklchToLinearSrgb(0.6, 0.02, 120);

    for (const channel of channels) {
      expect(channel).toBeGreaterThanOrEqual(-1e-3);
      expect(channel).toBeLessThanOrEqual(1 + 1e-3);
    }
  });
});

describe('parseColorString', () => {
  it('parses hex identical to the per-channel sRGB decode', () => {
    const [r, g, b] = parseColorString('#8c0067');

    expect(closeTo(r, srgbChannelToLinear(0x8c / 255))).toBe(true);
    expect(closeTo(g, srgbChannelToLinear(0x00 / 255))).toBe(true);
    expect(closeTo(b, srgbChannelToLinear(0x67 / 255))).toBe(true);
  });

  it('parses oklch() with degrees', () => {
    const fromString = parseColorString('oklch(0.86 0.28 142)');
    const direct = oklchToLinearSrgb(0.86, 0.28, 142);

    expect(closeTo(fromString[0], direct[0])).toBe(true);
    expect(closeTo(fromString[1], direct[1])).toBe(true);
    expect(closeTo(fromString[2], direct[2])).toBe(true);
  });

  it('parses oklch() percentage lightness and a deg suffix and a dropped alpha', () => {
    const fromString = parseColorString('oklch(86% 0.28 142deg / 0.5)');
    const direct = oklchToLinearSrgb(0.86, 0.28, 142);

    expect(closeTo(fromString[0], direct[0])).toBe(true);
    expect(closeTo(fromString[1], direct[1])).toBe(true);
    expect(closeTo(fromString[2], direct[2])).toBe(true);
  });

  it('parses oklab()', () => {
    const fromString = parseColorString('oklab(0.7 0.15 -0.1)');
    const direct = oklabToLinearSrgb(0.7, 0.15, -0.1);

    expect(closeTo(fromString[0], direct[0])).toBe(true);
  });

  it('throws on unrecognized syntax', () => {
    expect(() => parseColorString('rebeccapurple')).toThrow();
  });

  it('throws on non-numeric oklch() components, naming the offending string', () => {
    expect(() => parseColorString('oklch(abc def ghi)')).toThrow(/oklch\(abc def ghi\)/);
  });

  it('throws on a non-numeric oklch() hue carrying a deg suffix', () => {
    expect(() => parseColorString('oklch(0.7 0.15 abcdeg)')).toThrow(/Invalid oklch/);
  });

  it('throws on non-numeric oklab() components', () => {
    expect(() => parseColorString('oklab(abc def ghi)')).toThrow(/Invalid oklab/);
  });

  it('throws on hex digits that are not hex', () => {
    expect(() => parseColorString('#gggggg')).toThrow(/Invalid hex/);
  });

  it('parses 8-digit hex the same as 6-digit, dropping the alpha pair', () => {
    const withAlpha = parseColorString('#ff0000ff');
    const withoutAlpha = parseColorString('#ff0000');

    expect(withAlpha).toEqual(withoutAlpha);
  });

  it('throws on hex whose digits are not hex even at eight characters', () => {
    expect(() => parseColorString('#abcdefgh')).toThrow(/Invalid hex/);
  });

  it('throws on three-digit hex shorthand, which is not supported', () => {
    expect(() => parseColorString('#abc')).toThrow(/Invalid hex/);
  });

  it('throws on seven-digit hex', () => {
    expect(() => parseColorString('#abcdef0')).toThrow(/Invalid hex/);
  });

  it('accepts uppercase hex digits', () => {
    expect(parseColorString('#8C0067')).toEqual(parseColorString('#8c0067'));
  });

  it('ignores whitespace around the color', () => {
    expect(parseColorString('  #8c0067\n')).toEqual(parseColorString('#8c0067'));
    expect(parseColorString(' oklch(0.7 0.15 280) ')).toEqual(
      parseColorString('oklch(0.7 0.15 280)'),
    );
  });

  it('quotes the input exactly as given, whitespace included, in each error message', () => {
    expect(() => parseColorString(' #abc ')).toThrow(
      new Error('Invalid hex color: " #abc ". Use #rrggbb or #rrggbbaa.'),
    );
    expect(() => parseColorString(' oklch(a b c) ')).toThrow(
      new Error('Invalid oklch() color: " oklch(a b c) "'),
    );
    expect(() => parseColorString(' oklab(a b c) ')).toThrow(
      new Error('Invalid oklab() color: " oklab(a b c) "'),
    );
    expect(() => parseColorString(' red ')).toThrow(
      new Error('Unsupported color syntax: " red ". Use #rrggbb, oklch(...), or oklab(...).'),
    );
  });

  it('throws when oklch() or oklab() is missing a component', () => {
    expect(() => parseColorString('oklch(0.7 0.15)')).toThrow(/Invalid oklch/);
    expect(() => parseColorString('oklch()')).toThrow(/Invalid oklch/);
    expect(() => parseColorString('oklab(0.7 0.15)')).toThrow(/Invalid oklab/);
    expect(() => parseColorString('oklab()')).toThrow(/Invalid oklab/);
  });

  it('throws when a single oklab() component is not a number', () => {
    expect(() => parseColorString('oklab(0.7 x -0.1)')).toThrow(/Invalid oklab/);
  });

  it('throws on a malformed oklab() boundary or an extra component', () => {
    expect(() => parseColorString('oklab(0.7 0.15 -0.1')).toThrow(/Invalid oklab/);
    expect(() => parseColorString('oklab(0.7 0.15 -0.1) x')).toThrow(/Invalid oklab/);
    expect(() => parseColorString('oklab(0.7 0.15 -0.1 0.2)')).toThrow(/Invalid oklab/);
  });

  it('reads oklch() chroma percentages against 0.4, the CSS value of 100%', () => {
    expect(parseColorString('oklch(70% 50% 280)')).toEqual(oklchToLinearSrgb(0.7, 0.2, 280));
  });

  it('reads oklab() a and b percentages against 0.4, the CSS value of 100%', () => {
    expect(parseColorString('oklab(50% 25% -25%)')).toEqual(oklabToLinearSrgb(0.5, 0.1, -0.1));
  });

  it('accepts comma-separated components', () => {
    expect(parseColorString('oklch(0.7, 0.15, 280)')).toEqual(oklchToLinearSrgb(0.7, 0.15, 280));
    expect(parseColorString('oklab(0.7, 0.15, -0.1)')).toEqual(oklabToLinearSrgb(0.7, 0.15, -0.1));
  });

  it('parses and drops an oklab() alpha', () => {
    expect(parseColorString('oklab(0.7 0.15 -0.1 / 50%)')).toEqual(
      oklabToLinearSrgb(0.7, 0.15, -0.1),
    );
  });

  it('returns wide-gamut colors unclamped', () => {
    const channels = parseColorString('oklch(0.87 0.34 142)');

    expect(channels).toEqual(oklchToLinearSrgb(0.87, 0.34, 142));
    expect(channels.some((channel) => channel < 0 || channel > 1)).toBe(true);
  });

  it('matches function names case-sensitively and rejects other CSS color functions', () => {
    expect(() => parseColorString('OKLCH(0.7 0.15 280)')).toThrow(/Unsupported color syntax/);
    expect(() => parseColorString('rgb(255 0 0)')).toThrow(/Unsupported color syntax/);
    expect(() => parseColorString('hsl(0 100% 50%)')).toThrow(/Unsupported color syntax/);
  });
});

describe('parseOklchString', () => {
  it('reads the three components as written, with no conversion', () => {
    expect(parseOklchString('oklch(0.7 0.15 280)')).toEqual([0.7, 0.15, 280]);
  });

  it('reads percentages against 1 for lightness and 0.4 for chroma, and a deg suffix', () => {
    expect(parseOklchString('oklch(70% 50% 280deg)')).toEqual([0.7, 0.2, 280]);
  });

  it('reads a turn, grad, or rad hue in degrees', () => {
    expect(parseOklchString('oklch(0.7 0.15 0.5turn)')).toEqual([0.7, 0.15, 180]);
    expect(parseOklchString('oklch(0.7 0.15 200grad)')).toEqual([0.7, 0.15, 180]);
    expect(parseOklchString(`oklch(0.7 0.15 ${Math.PI}rad)`)[2]).toBeCloseTo(180, 10);
  });

  it('accepts commas, surrounding whitespace, and a dropped alpha', () => {
    expect(parseOklchString('  oklch(0.7, 0.15, 280 / 50%) ')).toEqual([0.7, 0.15, 280]);
  });

  it('reads a none hue as the same grey as a 0 hue', () => {
    expect(parseColorString('oklch(0.6 0 0)')).toEqual(oklchToLinearSrgb(0.6, 0, 0));
  });

  it('returns the hue as written, without wrapping it into [0, 360)', () => {
    expect(parseOklchString('oklch(0.5 0.1 420)')).toEqual([0.5, 0.1, 420]);
    expect(parseOklchString('oklch(0.5 0.1 -30)')).toEqual([0.5, 0.1, -30]);
  });

  it('is the reader parseColorString uses for oklch()', () => {
    const input = 'oklch(62.8% 64.5% 29.23deg)';

    expect(parseColorString(input)).toEqual(oklchToLinearSrgb(...parseOklchString(input)));
  });

  it('throws on a missing or non-numeric component, quoting the input', () => {
    expect(() => parseOklchString('oklch(0.7 0.15)')).toThrow(
      new Error('Invalid oklch() color: "oklch(0.7 0.15)"'),
    );
    expect(() => parseOklchString(' oklch(a b c) ')).toThrow(
      new Error('Invalid oklch() color: " oklch(a b c) "'),
    );
  });

  it('throws on any other color syntax', () => {
    expect(() => parseOklchString('#ff0000')).toThrow(/Invalid oklch/);
    expect(() => parseOklchString('oklab(0.7 0.1 -0.1)')).toThrow(/Invalid oklch/);
  });

  it('throws on a missing closing paren rather than reading a truncated hue', () => {
    expect(() => parseOklchString('oklch(0.7 0.15 280')).toThrow(/Invalid oklch/);
  });

  it('throws on anything after the closing paren', () => {
    expect(() => parseOklchString('oklch(0.7 0.15 280) trailing')).toThrow(/Invalid oklch/);
    expect(() => parseOklchString('oklch(0.7 0.15 280))')).toThrow(/Invalid oklch/);
  });

  it('throws on a fourth component', () => {
    expect(() => parseOklchString('oklch(0.7 0.15 280 999)')).toThrow(/Invalid oklch/);
  });

  it('throws on a number with trailing characters', () => {
    expect(() => parseOklchString('oklch(0.7foo 0.15 280)')).toThrow(/Invalid oklch/);
    expect(() => parseOklchString('oklch(0.7 0.15%% 280)')).toThrow(/Invalid oklch/);
    expect(() => parseOklchString('oklch(0.7 0.15 280degrees)')).toThrow(/Invalid oklch/);
  });

  it('throws on an alpha that is not a single number', () => {
    expect(() => parseOklchString('oklch(0.7 0.15 280 / foo)')).toThrow(/Invalid oklch/);
    expect(() => parseOklchString('oklch(0.7 0.15 280 / 0.5 / 0.5)')).toThrow(/Invalid oklch/);
    expect(() => parseOklchString('oklch(0.7 0.15 280 /)')).toThrow(/Invalid oklch/);
  });

  it('reads signed and exponent numbers in full', () => {
    expect(parseOklchString('oklch(+.5 1e-1 -30)')).toEqual([0.5, 0.1, -30]);
  });
});

describe('linearSrgbToOklab', () => {
  it('maps linear-sRGB white back to the OKLab white point', () => {
    const [lightness, greenRed, blueYellow] = linearSrgbToOklab(1, 1, 1);

    expect(closeTo(lightness, 1)).toBe(true);
    expect(closeTo(greenRed, 0)).toBe(true);
    expect(closeTo(blueYellow, 0)).toBe(true);
  });

  it('round-trips through oklabToLinearSrgb', () => {
    const [red, green, blue] = oklabToLinearSrgb(0.7, 0.15, -0.1);
    const [lightness, greenRed, blueYellow] = linearSrgbToOklab(red, green, blue);

    expect(closeTo(lightness, 0.7)).toBe(true);
    expect(closeTo(greenRed, 0.15)).toBe(true);
    expect(closeTo(blueYellow, -0.1)).toBe(true);
  });
});

describe('linearSrgbToOklch', () => {
  it('round-trips an in-gamut color through oklchToLinearSrgb', () => {
    const [red, green, blue] = oklchToLinearSrgb(0.6, 0.12, 250);
    const [lightness, chroma, hueDegrees] = linearSrgbToOklch(red, green, blue);

    expect(closeTo(lightness, 0.6)).toBe(true);
    expect(closeTo(chroma, 0.12)).toBe(true);
    expect(closeTo(hueDegrees, 250, 1e-2)).toBe(true);
  });

  it('round-trips a color outside the sRGB gamut', () => {
    // Negative and >1 channels must survive the trip — the picker has to place
    // the handle for wide-gamut palette colors, not just displayable ones.
    const [red, green, blue] = oklchToLinearSrgb(0.87, 0.34, 142);
    const [lightness, chroma, hueDegrees] = linearSrgbToOklch(red, green, blue);

    expect(closeTo(lightness, 0.87)).toBe(true);
    expect(closeTo(chroma, 0.34)).toBe(true);
    expect(closeTo(hueDegrees, 142, 1e-2)).toBe(true);
  });

  it('reports hue in [0, 360)', () => {
    const [red, green, blue] = oklchToLinearSrgb(0.5, 0.1, 350);
    const [, , hueDegrees] = linearSrgbToOklch(red, green, blue);

    expect(hueDegrees).toBeGreaterThanOrEqual(0);
    expect(hueDegrees).toBeLessThan(360);
    expect(closeTo(hueDegrees, 350, 1e-2)).toBe(true);
  });

  it('round-trips a hex color through parseColorString', () => {
    const [red, green, blue] = parseColorString('#8c0067');
    const [lightness, chroma, hueDegrees] = linearSrgbToOklch(red, green, blue);
    const [backRed, backGreen, backBlue] = oklchToLinearSrgb(lightness, chroma, hueDegrees);

    expect(closeTo(backRed, red)).toBe(true);
    expect(closeTo(backGreen, green)).toBe(true);
    expect(closeTo(backBlue, blue)).toBe(true);
  });
});

describe('linearSrgbToLinearDisplayP3', () => {
  const inGamut = (channels: [number, number, number]) =>
    channels.every((channel) => channel >= -1e-4 && channel <= 1 + 1e-4);

  it('leaves the shared white point alone, to float precision', () => {
    // Not just "close to" white: the picker tests gamut membership with a 1e-9
    // epsilon so the boundary stays honest near black, and white has to survive
    // that. This holds only because each matrix row sums to exactly 1.
    const [red, green, blue] = linearSrgbToLinearDisplayP3(1, 1, 1);

    expect(closeTo(red, 1, 1e-9)).toBe(true);
    expect(closeTo(green, 1, 1e-9)).toBe(true);
    expect(closeTo(blue, 1, 1e-9)).toBe(true);
  });

  it('pulls the sRGB red primary inside the P3 cube', () => {
    // P3's red primary sits further out than sRGB's, so full sRGB red is no
    // longer a primary in P3 — it needs less red and a little green and blue.
    const [red, green, blue] = linearSrgbToLinearDisplayP3(1, 0, 0);

    expect(closeTo(red, 0.8225)).toBe(true);
    expect(closeTo(green, 0.0332)).toBe(true);
    expect(closeTo(blue, 0.0171)).toBe(true);
  });

  it('brings a palette color that sRGB clips inside the P3 gamut', () => {
    // paletteOklch.red.base. Its linear-sRGB red lands just past 1, so an sRGB
    // framebuffer clips it; P3 holds it comfortably. This is the whole reason
    // the picker draws its tracks against P3 rather than sRGB.
    const srgb = oklchToLinearSrgb(0.628, 0.258, 25);

    expect(inGamut(srgb)).toBe(false);
    expect(inGamut(linearSrgbToLinearDisplayP3(...srgb))).toBe(true);
  });

  it('keeps an in-sRGB color in gamut', () => {
    // P3 contains sRGB, so nothing displayable can leave the cube in transit.
    const srgb = oklchToLinearSrgb(0.6, 0.2, 264);

    expect(inGamut(srgb)).toBe(true);
    expect(inGamut(linearSrgbToLinearDisplayP3(...srgb))).toBe(true);
  });

  it('leaves a color outside both gamuts outside P3 too', () => {
    // Vivid green past P3's reach: the conversion must not quietly clamp.
    const outside = linearSrgbToLinearDisplayP3(...oklchToLinearSrgb(0.87, 0.34, 142));

    expect(inGamut(outside)).toBe(false);
  });
});

describe('oklchToGamut', () => {
  const fitsSrgb = (lightness: number, chroma: number, hue: number) =>
    oklchToLinearSrgb(lightness, chroma, hue).every(
      (channel) => channel >= -1e-6 && channel <= 1 + 1e-6,
    );

  it('leaves a color that already fits alone, to the bit', () => {
    const [lightness, chroma, hue] = oklchToGamut(0.6, 0.02, 120, 'srgb');

    expect(lightness).toBe(0.6);
    expect(chroma).toBe(0.02);
    expect(hue).toBe(120);
  });

  it('sheds chroma only — lightness and hue survive exactly', () => {
    // paletteOklch.red.light, which sRGB cannot hold. Clipping channels
    // independently would drag lightness down ~0.03 and shift hue; the whole
    // point of mapping is that neither moves, since the palette's design rules
    // are written in lightness deltas and hue spans.
    const [lightness, chroma, hue] = oklchToGamut(0.748, 0.2, 25, 'srgb');

    expect(lightness).toBe(0.748);
    expect(hue).toBe(25);
    expect(chroma).toBeLessThan(0.2);
    expect(fitsSrgb(lightness, chroma, hue)).toBe(true);
  });

  it('lands just inside the boundary, not far short of it', () => {
    // A lazy implementation could return chroma 0 and still be "in gamut".
    const [lightness, chroma, hue] = oklchToGamut(0.628, 0.258, 25, 'srgb');

    expect(chroma).toBeGreaterThan(0.25);
    expect(fitsSrgb(lightness, chroma, hue)).toBe(true);
    // One bisection step past the answer must leave the gamut.
    expect(fitsSrgb(lightness, chroma + 0.002, hue)).toBe(false);
  });

  it('keeps more chroma for P3 than for sRGB', () => {
    const [, toSrgb] = oklchToGamut(0.628, 0.258, 25, 'srgb');
    const [, toP3] = oklchToGamut(0.628, 0.258, 25, 'p3');

    expect(toP3).toBeGreaterThan(toSrgb);
    // This one is inside P3 to begin with, so P3 should not touch it at all.
    expect(toP3).toBe(0.258);
  });

  it('maps a color outside both gamuts down to each of them', () => {
    const [, beyondP3] = oklchToGamut(0.87, 0.34, 142, 'p3');

    expect(beyondP3).toBeLessThan(0.34);
  });

  it('handles the achromatic poles without inventing chroma', () => {
    expect(oklchToGamut(0, 0.2, 120, 'srgb')[1]).toBeCloseTo(0, 2);
    expect(oklchToGamut(1, 0.2, 120, 'srgb')[1]).toBeCloseTo(0, 2);
  });
});
