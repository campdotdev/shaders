import { srgbChannelToLinear } from './cpu-transfer.js';

export function oklabToLinearSrgb(
  lightness: number,
  greenRed: number,
  blueYellow: number,
): [number, number, number] {
  const longRoot = lightness + 0.3963377774 * greenRed + 0.2158037573 * blueYellow;
  const mediumRoot = lightness - 0.1055613458 * greenRed - 0.0638541728 * blueYellow;
  const shortRoot = lightness - 0.0894841775 * greenRed - 1.291485548 * blueYellow;

  const longCone = longRoot * longRoot * longRoot;
  const mediumCone = mediumRoot * mediumRoot * mediumRoot;
  const shortCone = shortRoot * shortRoot * shortRoot;

  const red = 4.0767416621 * longCone - 3.3077115913 * mediumCone + 0.2309699292 * shortCone;
  const green = -1.2684380046 * longCone + 2.6097574011 * mediumCone - 0.3413193965 * shortCone;
  const blue = -0.0041960863 * longCone - 0.7034186147 * mediumCone + 1.707614701 * shortCone;

  return [red, green, blue];
}

export function oklchToLinearSrgb(
  lightness: number,
  chroma: number,
  hueDegrees: number,
): [number, number, number] {
  const hueRadians = (hueDegrees * Math.PI) / 180;
  const greenRed = chroma * Math.cos(hueRadians);
  const blueYellow = chroma * Math.sin(hueRadians);

  return oklabToLinearSrgb(lightness, greenRed, blueYellow);
}

export function linearSrgbToLinearDisplayP3(
  red: number,
  green: number,
  blue: number,
): [number, number, number] {
  return [
    0.8224619687 * red + 0.1775380313 * green,
    0.0331941989 * red + 0.9668058011 * green,
    0.0170826307 * red + 0.0723974407 * green + 0.9105199286 * blue,
  ];
}

export type OutputGamut = 'srgb' | 'p3';

const GAMUT_EPSILON = 1e-9;

const GAMUT_BISECTION_STEPS = 24;

export function oklchInGamut(
  lightness: number,
  chroma: number,
  hueDegrees: number,
  gamut: OutputGamut,
): boolean {
  const [red, green, blue] = oklchToLinearSrgb(lightness, chroma, hueDegrees);
  const channels =
    gamut === 'p3' ? linearSrgbToLinearDisplayP3(red, green, blue) : [red, green, blue];

  return channels.every((channel) => channel >= -GAMUT_EPSILON && channel <= 1 + GAMUT_EPSILON);
}

export function oklchToGamut(
  lightness: number,
  chroma: number,
  hueDegrees: number,
  gamut: OutputGamut,
): [number, number, number] {
  if (oklchInGamut(lightness, chroma, hueDegrees, gamut)) {
    return [lightness, chroma, hueDegrees];
  }

  let inside = 0;
  let outside = chroma;

  for (let step = 0; step < GAMUT_BISECTION_STEPS; step += 1) {
    const middle = (inside + outside) / 2;

    if (oklchInGamut(lightness, middle, hueDegrees, gamut)) {
      inside = middle;
    } else {
      outside = middle;
    }
  }

  return [lightness, inside, hueDegrees];
}

export function linearSrgbToOklab(
  red: number,
  green: number,
  blue: number,
): [number, number, number] {
  const longCone = 0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue;
  const mediumCone = 0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue;
  const shortCone = 0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue;

  const longRoot = Math.cbrt(longCone);
  const mediumRoot = Math.cbrt(mediumCone);
  const shortRoot = Math.cbrt(shortCone);

  return [
    0.2104542553 * longRoot + 0.793617785 * mediumRoot - 0.0040720468 * shortRoot,
    1.9779984951 * longRoot - 2.428592205 * mediumRoot + 0.4505937099 * shortRoot,
    0.0259040371 * longRoot + 0.7827717662 * mediumRoot - 0.808675766 * shortRoot,
  ];
}

export function linearSrgbToOklch(
  red: number,
  green: number,
  blue: number,
): [number, number, number] {
  const [lightness, greenRed, blueYellow] = linearSrgbToOklab(red, green, blue);

  const chroma = Math.sqrt(greenRed * greenRed + blueYellow * blueYellow);
  const hueDegrees = (Math.atan2(blueYellow, greenRed) * 180) / Math.PI;

  return [lightness, chroma, (hueDegrees + 360) % 360];
}

const NUMBER_TOKEN = /^[+-]?(\d+|\d*\.\d+)(e[+-]?\d+)?$/i;

function parseNumber(token: string): number {
  return NUMBER_TOKEN.test(token) ? Number(token) : NaN;
}

function parseComponent(token: string, scale: number): number {
  const trimmed = token.trim();

  if (trimmed.endsWith('%')) {
    return (parseNumber(trimmed.slice(0, -1)) / 100) * scale;
  }

  return parseNumber(trimmed);
}

function functionArgs(input: string, prefix: string): string[] {
  if (!input.endsWith(')')) {
    return [];
  }

  const [components = '', alpha, ...extra] = input.slice(prefix.length, -1).split('/');
  const tokens = components
    .trim()
    .split(/[\s,]+/)
    .filter((token) => token.length > 0);

  if (tokens.length !== 3 || extra.length > 0) {
    return [];
  }

  if (alpha !== undefined && !Number.isFinite(parseComponent(alpha, 1))) {
    return [];
  }

  return tokens;
}

const HEX_COLOR = /^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

function parseHexColor(value: string, input: string): [number, number, number] {
  const hex = value.slice(1);

  if (!HEX_COLOR.test(hex)) {
    throw new Error(`Invalid hex color: "${input}". Use #rrggbb or #rrggbbaa.`);
  }

  return [
    srgbChannelToLinear(parseInt(hex.slice(0, 2), 16) / 255),
    srgbChannelToLinear(parseInt(hex.slice(2, 4), 16) / 255),
    srgbChannelToLinear(parseInt(hex.slice(4, 6), 16) / 255),
  ];
}

const DEGREES_PER_UNIT: Record<string, number> = {
  deg: 1,
  grad: 360 / 400,
  rad: 180 / Math.PI,
  turn: 360,
};

const HUE_TOKEN = /^(.*?)(deg|grad|rad|turn)?$/;

function parseHue(token: string): number {
  const [, numberToken = '', unit = 'deg'] = HUE_TOKEN.exec(token) ?? [];

  return parseNumber(numberToken) * (DEGREES_PER_UNIT[unit] ?? NaN);
}

export function parseOklchString(input: string): [number, number, number] {
  const value = input.trim();

  if (!value.startsWith('oklch(')) {
    throw new Error(`Invalid oklch() color: "${input}"`);
  }

  const [lightnessToken, chromaToken, hueToken] = functionArgs(value, 'oklch(');

  if (lightnessToken === undefined || chromaToken === undefined || hueToken === undefined) {
    throw new Error(`Invalid oklch() color: "${input}"`);
  }

  const lightness = parseComponent(lightnessToken, 1);
  const chroma = parseComponent(chromaToken, 0.4);
  const hueDegrees = hueToken === 'none' ? 0 : parseHue(hueToken);

  if (!Number.isFinite(lightness) || !Number.isFinite(chroma) || !Number.isFinite(hueDegrees)) {
    throw new Error(`Invalid oklch() color: "${input}"`);
  }

  return [lightness, chroma, hueDegrees];
}

function parseOklabColor(value: string, input: string): [number, number, number] {
  const [lightnessToken, aToken, bToken] = functionArgs(value, 'oklab(');

  if (lightnessToken === undefined || aToken === undefined || bToken === undefined) {
    throw new Error(`Invalid oklab() color: "${input}"`);
  }

  const lightness = parseComponent(lightnessToken, 1);
  const greenRed = parseComponent(aToken, 0.4);
  const blueYellow = parseComponent(bToken, 0.4);

  if (!Number.isFinite(lightness) || !Number.isFinite(greenRed) || !Number.isFinite(blueYellow)) {
    throw new Error(`Invalid oklab() color: "${input}"`);
  }

  return oklabToLinearSrgb(lightness, greenRed, blueYellow);
}

export function parseColorString(input: string): [number, number, number] {
  const value = input.trim();

  if (value.startsWith('#')) {
    return parseHexColor(value, input);
  }

  if (value.startsWith('oklch(')) {
    return oklchToLinearSrgb(...parseOklchString(input));
  }

  if (value.startsWith('oklab(')) {
    return parseOklabColor(value, input);
  }

  throw new Error(`Unsupported color syntax: "${input}". Use #rrggbb, oklch(...), or oklab(...).`);
}
