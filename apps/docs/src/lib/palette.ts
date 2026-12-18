import { accents } from './accents';

const gray = {
  hex: [
    '#0E0E0E',
    '#151515',
    '#232323',
    '#2E2E2E',
    '#393939',
    '#464646',
    '#585858',
    '#717171',
    '#8F8F8F',
    '#A4A4A4',
    '#D2D2D2',
    '#E8E8E8',
  ],
  oklch: [
    'oklch(0.163 0 0)',
    'oklch(0.196 0 0)',
    'oklch(0.255 0 0)',
    'oklch(0.303 0 0)',
    'oklch(0.346 0 0)',
    'oklch(0.395 0 0)',
    'oklch(0.460 0 0)',
    'oklch(0.549 0 0)',
    'oklch(0.650 0 0)',
    'oklch(0.720 0 0)',
    'oklch(0.863 0 0)',
    'oklch(0.932 0 0)',
  ],
} as const;

const moss = {
  hex: [
    '#0D0F06',
    '#14170C',
    '#212419',
    '#2D3025',
    '#383B30',
    '#45483C',
    '#565A4D',
    '#6F7366',
    '#8D9184',
    '#A3A69C',
    '#D1D2CF',
    '#E8E8E8',
  ],
  oklch: [
    'oklch(0.163 0.020 120)',
    'oklch(0.196 0.020 120)',
    'oklch(0.255 0.020 120)',
    'oklch(0.303 0.020 120)',
    'oklch(0.346 0.020 120)',
    'oklch(0.395 0.020 120)',
    'oklch(0.460 0.020 120)',
    'oklch(0.549 0.020 120)',
    'oklch(0.650 0.020 120)',
    'oklch(0.720 0.015 120)',
    'oklch(0.863 0.005 120)',
    'oklch(0.932 0.000 120)',
  ],
} as const;

const black = {
  hex: moss.hex[0],
  oklch: moss.oklch[0],
} as const;

const white = {
  hex: moss.hex[11],
  oklch: moss.oklch[11],
} as const;

const limeScale = {
  hex: [
    '#111505',
    '#171C04',
    '#252D00',
    '#313B00',
    '#3C4800',
    '#485700',
    '#5A6B01',
    '#728701',
    '#93AD02',
    '#A4C102',
    '#CCE288',
    '#E3F0BD',
  ],
  oklch: [
    'oklch(0.185 0.031 120)',
    'oklch(0.216 0.043 120)',
    'oklch(0.280 0.077 120)',
    'oklch(0.331 0.091 120)',
    'oklch(0.377 0.104 120)',
    'oklch(0.428 0.118 120)',
    'oklch(0.496 0.136 120)',
    'oklch(0.585 0.161 120)',
    'oklch(0.703 0.194 120)',
    'oklch(0.761 0.186 120)',
    'oklch(0.875 0.117 120)',
    'oklch(0.933 0.068 120)',
  ],
} as const;

const brandLime = {
  hex: limeScale.hex[9],
  oklch: limeScale.oklch[9],
} as const;

export const palette = {
  black: black.hex,
  white: white.hex,
  gray: gray.hex,
  moss: moss.hex,
  limeScale: limeScale.hex,
  brandLime: brandLime.hex,
  red: accents.red.hex,
  orange: accents.orange.hex,
  amber: accents.amber.hex,
  lime: accents.lime.hex,
  green: accents.green.hex,
  teal: accents.teal.hex,
  cyan: accents.cyan.hex,
  sky: accents.sky.hex,
  blue: accents.blue.hex,
  violet: accents.violet.hex,
  purple: accents.purple.hex,
  magenta: accents.magenta.hex,
} as const;

export const paletteOklch = {
  black: black.oklch,
  white: white.oklch,
  gray: gray.oklch,
  moss: moss.oklch,
  limeScale: limeScale.oklch,
  brandLime: brandLime.oklch,
  red: accents.red.oklch,
  orange: accents.orange.oklch,
  amber: accents.amber.oklch,
  lime: accents.lime.oklch,
  green: accents.green.oklch,
  teal: accents.teal.oklch,
  cyan: accents.cyan.oklch,
  sky: accents.sky.oklch,
  blue: accents.blue.oklch,
  violet: accents.violet.oklch,
  purple: accents.purple.oklch,
  magenta: accents.magenta.oklch,
} as const;
