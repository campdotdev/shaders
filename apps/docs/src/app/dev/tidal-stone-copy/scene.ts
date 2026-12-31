import { palette } from '@/lib/palette';

import { initialTuning } from '../aurora-ridges/vein-settings';
import { printStack } from '../pattern-gallery/print';
import { ridgePattern as ridges } from '../ridges/pattern';
import {
  closedWidth,
  mineral,
  tidalDefaults,
  tideSpeed,
  waveFrequency,
  waveSpeed,
  waveWidth,
} from '../tidal-stone/settings';
import { waves } from '../waves';
import { mineralVeins, type Surface } from './patterns';

const { amplitude, opening, scale, waviness } = tidalDefaults;
const [base, shadow, midtone, light] = mineral;
const withHighlight = (color: string) => [base, shadow, midtone, light, color] as const;

export const highlights = {
  Mint: mineral,
  Gold: withHighlight(palette.amber[9]),
  Rose: withHighlight(palette.magenta[9]),
  Violet: withHighlight(palette.violet[9]),
  Ice: withHighlight(palette.sky[10]),
};

export interface Settings {
  frequency: number;
  opening: number;
  colors: Surface['colors'];
}

export const presets = {
  default: { frequency: waveFrequency, opening, colors: highlights.Mint },
  amber: { frequency: 1.4, opening: 0.045, colors: highlights.Gold },
} satisfies Record<string, Settings>;

export function tidalStone(settings: Settings, speed = tideSpeed(waveSpeed)) {
  const tide = waves({ frequency: settings.frequency, amplitude, speed }).band(waveWidth);
  const stone = ridges({ scale, waviness });

  return mineralVeins(stone, {
    ...initialTuning,
    width: tide.remap(closedWidth, settings.opening),
  }).palette(settings.colors);
}

export function printStone(color: Surface) {
  return printStack('Tidal Stone', [{ component: 'Fill', props: { color } }]);
}
