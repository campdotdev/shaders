import { linearSrgbToOklch, parseColorString, parseOklchString } from '@camp-dev/shaders/color';

export interface OklchColor {
  lightness: number;
  chroma: number;
  hue: number;
}

export const MAX_CHROMA = 0.4;

const round = (value: number, places: number) => {
  const factor = 10 ** places;

  return Math.round(value * factor) / factor;
};

export function parseToOklch(input: string): OklchColor {
  if (input.trim().startsWith('oklch(')) {
    const [lightness, chroma, hue] = parseOklchString(input);

    return {
      lightness,
      chroma,
      hue: ((hue % 360) + 360) % 360,
    };
  }

  const [lightness, chroma, hue] = linearSrgbToOklch(...parseColorString(input));

  return { lightness, chroma, hue };
}

export function formatOklch({ lightness, chroma, hue }: OklchColor): string {
  return `oklch(${round(lightness, 3)} ${round(chroma, 3)} ${round(hue, 1)})`;
}
