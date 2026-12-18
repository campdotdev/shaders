import { printCrossSection, seedCrossSection } from '@/app/components/fluted-glass/cross-section';
import { seedStyleDials } from '@/app/components/fractal-noise/style-dials';
import { seedLineColors } from '@/app/components/wave-lines/line-colors';

import type { ComponentName, StackEntry } from './define';
import type { SeedFields } from './store';

export type PrintFields = (
  entry: StackEntry,
  props: Record<string, unknown>,
) => Record<string, unknown>;

type FieldsTransform = (props: Record<string, unknown>) => Record<string, unknown>;

const SEEDS: Partial<Record<ComponentName, FieldsTransform>> = {
  FlutedGlass: seedCrossSection,
  FractalNoise: seedStyleDials,
  WaveLines: seedLineColors,
};

const PRINTERS: Partial<Record<ComponentName, FieldsTransform>> = {
  FlutedGlass: printCrossSection,
};

export const seedFields: SeedFields = (entry, props) => SEEDS[entry.component]?.(props) ?? props;

export const printFields: PrintFields = (entry, props) =>
  PRINTERS[entry.component]?.(props) ?? props;
