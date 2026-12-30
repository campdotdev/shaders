import { printScene } from '@/compositions/generate';
import { palette } from '@/lib/palette';
import { INDENT, printFlat } from '@/lib/print-jsx';

import { initialTuning } from '../aurora-ridges/vein-settings';
import {
  closedWidth,
  mineral,
  tidalDefaults,
  waveFrequency,
  waveSpeed,
  waveWidth,
} from '../tidal-stone/settings';
import { waves } from '../waves';
import { mineralVeins, ridges, type Surface } from './patterns';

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

export function tidalStone(settings: Settings, speed = waveSpeed) {
  const tide = waves({ frequency: settings.frequency, amplitude, speed }).band(waveWidth);
  const stone = ridges({ scale, waviness });

  return mineralVeins(stone, {
    ...initialTuning,
    width: tide.remap(closedWidth, settings.opening),
  }).palette(settings.colors);
}

export function copyReact({ field, options, colors }: Surface) {
  const { wave, pixels, min, max } = options.width;

  return printScene({
    title: 'Tidal Stone',
    imports: ['Fill', 'mineralVeins', 'ridges', 'waves'],
    declarations: [
      `const tide = waves(${printFlat(wave)}).band(${printFlat(pixels)});`,
      `const stone = ridges(${printFlat(field.options)});`,
      '',
      'const surface = mineralVeins(stone, {',
      `  level: ${printFlat(options.level)},`,
      `  frequency: ${printFlat(options.frequency)},`,
      `  strength: ${printFlat(options.strength)},`,
      `  width: tide.remap(${printFlat(min)}, ${printFlat(max)}),`,
      `}).palette(${printFlat(colors)});`,
      '',
    ],
    elements: [`${INDENT.repeat(3)}<Fill color={surface} />`],
  });
}
