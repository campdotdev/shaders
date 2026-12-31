import type { ControlsOfEntry } from '@/compositions/define';
import { createPresetStore } from '@/compositions/store';

import { composition, type WaveSettings } from '../lines/gallery/composition';
import { activeStack, preset } from '../lines/gallery/scene';
import { ridgeDefaults, ridgeScene } from '../ridges/scene';
import { presets, tidalStone } from '../tidal-stone-copy/scene';
import { initial, sharedTide } from '../tide/scene';

interface Dots<Size> {
  color: string;
  spacing: number;
  size: Size;
}

function entries<Color, Size>({
  color,
  dots,
}: {
  color: Color;
  dots: Dots<Size>;
}): { surface: { color: Color }; dots: Dots<Size> } {
  return { surface: { color }, dots };
}

const ridges = entries(ridgeScene(ridgeDefaults));
const tide = entries(sharedTide(initial));
const stone = { surface: { color: tidalStone(presets.default) } };

export type GallerySettings = typeof ridges | typeof tide | typeof stone | WaveSettings;

type Controls<T> = T extends GallerySettings
  ? {
      [K in keyof T & string]: ControlsOfEntry<K, T[K]>;
    }[keyof T & string]
  : never;

interface PatternDocument<T extends GallerySettings = GallerySettings> {
  slug: string;
  title: string;
  defaultPresetName: string;
  initial: T;
  presets: ReadonlyArray<{ name: string; state: T }>;
  controls: ReadonlyArray<Controls<T>>;
}

const ridgeDocument = {
  slug: 'ridges',
  title: 'Ridges',
  defaultPresetName: 'Peaks',
  initial: ridges,
  presets: [
    { name: 'Valleys', state: entries(ridgeScene({ ...ridgeDefaults, valley: 9, peak: 0.5 })) },
  ],
  controls: [
    {
      kind: 'slider',
      entry: 'surface',
      path: 'color.ridges.options.scale',
      label: 'Scale',
      min: 0.25,
      max: 3,
      step: 0.05,
    },
    {
      kind: 'slider',
      entry: 'surface',
      path: 'color.ridges.options.waviness',
      label: 'Waviness',
      min: 0,
      max: 1,
      step: 0.05,
    },
    {
      kind: 'slider',
      entry: 'dots',
      path: 'size.min',
      label: 'Valley size (px)',
      min: 0,
      max: 10,
      step: 0.5,
    },
    {
      kind: 'slider',
      entry: 'dots',
      path: 'size.max',
      label: 'Peak size (px)',
      min: 0,
      max: 10,
      step: 0.5,
    },
    { kind: 'color', entry: 'dots', path: 'color', label: 'Dots' },
  ],
} satisfies PatternDocument<typeof ridges>;

const stoneDocument = {
  slug: 'tidal-stone',
  title: 'Tidal Stone',
  defaultPresetName: 'Mint',
  initial: stone,
  presets: [{ name: 'Amber', state: { surface: { color: tidalStone(presets.amber) } } }],
  controls: [
    {
      kind: 'slider',
      entry: 'surface',
      path: 'color.options.width.wave.frequency',
      label: 'Wave frequency',
      min: 0.1,
      max: 4,
      step: 0.05,
    },
    {
      kind: 'slider',
      entry: 'surface',
      path: 'color.options.width.max',
      label: 'Opening',
      min: 0.001,
      max: 0.08,
      step: 0.001,
    },
    {
      kind: 'slider',
      entry: 'surface',
      path: 'color.field.options.waviness',
      label: 'Waviness',
      min: 0,
      max: 1,
      step: 0.05,
    },
    { kind: 'color', entry: 'surface', path: 'color.colors.4', label: 'Highlight' },
  ],
} satisfies PatternDocument<typeof stone>;

const tideDocument = {
  slug: 'tide',
  title: 'Shared Tide',
  defaultPresetName: 'Swell',
  initial: tide,
  presets: [
    { name: 'Ripples', state: entries(sharedTide({ ...initial, frequency: 3, pixels: 80 })) },
  ],
  controls: [
    {
      kind: 'slider',
      entry: 'surface',
      path: 'color.wave.frequency',
      label: 'Frequency',
      min: 0.25,
      max: 5,
      step: 0.05,
    },
    {
      kind: 'slider',
      entry: 'surface',
      path: 'color.wave.amplitude',
      label: 'Amplitude',
      min: 0,
      max: 0.9,
      step: 0.05,
    },
    {
      kind: 'slider',
      entry: 'dots',
      path: 'size.pixels',
      label: 'Band width (px)',
      min: 2,
      max: 320,
      step: 2,
    },
    {
      kind: 'slider',
      entry: 'dots',
      path: 'size.max',
      label: 'Peak size (px)',
      min: 1,
      max: 10,
      step: 0.5,
    },
    { kind: 'color', entry: 'dots', path: 'color', label: 'Dots' },
  ],
} satisfies PatternDocument<typeof tide>;

const linesDocument = {
  slug: composition.slug,
  title: composition.title,
  defaultPresetName: composition.defaultPresetName,
  initial: preset(composition.defaultPresetName),
  presets: composition.presets.map(({ name }) => ({ name, state: preset(name) })),
  controls: composition.controls,
} satisfies PatternDocument<WaveSettings>;

export const documents: readonly PatternDocument[] = [
  ridgeDocument,
  stoneDocument,
  tideDocument,
  linesDocument,
];

export function createEditor(document: PatternDocument) {
  return createPresetStore(
    document.defaultPresetName,
    (name) => {
      if (name === document.defaultPresetName) return document.initial;
      const selected = document.presets.find((item) => item.name === name);

      if (!selected) throw new Error(`Unknown ${document.title} preset "${name}".`);

      return selected.state;
    },
    { preserveSharing: true },
  );
}

type Entry =
  | { component: 'Lines'; props: WaveSettings['bands'] }
  | { component: 'Bloom'; props: WaveSettings['bloom'] }
  | {
      component: 'Fill';
      props: { color: Exclude<GallerySettings, WaveSettings>['surface']['color'] };
    }
  | { component: 'DotField'; props: typeof ridges.dots | typeof tide.dots };

export function patternStack(settings: GallerySettings, paused = false): Entry[] {
  if ('bands' in settings) return activeStack(settings, paused);

  const state = paused ? structuredClone(settings) : settings;

  if (paused) {
    const { color } = state.surface;

    color.colors = settings.surface.color.colors;

    if ('field' in color) color.options.width.wave.speed = 0;
    else if ('wave' in color) color.wave.speed = 0;
    else color.ridges.options.speed = 0;
  }

  const stack: Entry[] = [{ component: 'Fill', props: state.surface }];

  if ('dots' in state) stack.push({ component: 'DotField', props: state.dots });

  return stack;
}
