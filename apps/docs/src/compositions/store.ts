import { type ControlStore, createControlStore } from '@/components/controls/store';
import { isRecord } from '@/lib/is-record';

import type { ComponentName, Composition, EntryProps, StackEntry } from './define';

export interface PresetList {
  readonly defaultPresetName: string;
  readonly presets: ReadonlyArray<{ readonly name: string }>;
}

export function presetNames(composition: PresetList): string[] {
  return [composition.defaultPresetName, ...composition.presets.map(({ name }) => name)];
}

export type CompositionState = Record<string, Record<string, unknown>>;

export type CompositionDefaults = Readonly<Record<string, EntryProps>>;

const POSITIONED_STOP_COMPONENTS: ReadonlySet<ComponentName> = new Set([
  'Aurora',
  'ConicGradient',
  'LinearGradient',
  'LiquidGradient',
  'RadialGradient',
]);

export function withStopPositions(
  component: ComponentName,
  props: EntryProps,
): Record<string, unknown> {
  const { stops } = props;

  if (!POSITIONED_STOP_COMPONENTS.has(component) || !Array.isArray(stops)) return { ...props };

  const lastIndex = Math.max(stops.length - 1, 1);

  return {
    ...props,
    stops: stops.map((stop: unknown, index) =>
      isRecord(stop) && typeof stop.position !== 'number'
        ? { ...stop, position: index / lastIndex }
        : stop,
    ),
  };
}

export function presetProps(
  composition: Composition,
  defaults: CompositionDefaults,
  presetName: string,
): CompositionState {
  const isDefault = presetName === composition.defaultPresetName;
  const preset = isDefault
    ? undefined
    : composition.presets.find(({ name }) => name === presetName);

  if (!isDefault && preset === undefined) {
    throw new Error(`${composition.title} has no preset named "${presetName}".`);
  }

  return Object.fromEntries(
    composition.stack.map((entry) => [
      entry.id,
      withStopPositions(entry.component, {
        ...defaults[entry.id],
        ...entry.props,
        ...preset?.props[entry.id],
      }),
    ]),
  );
}

export interface CompositionStore extends ControlStore<CompositionState> {
  getPreset: () => string;
  seed: SeedFields;
  loadPreset: (presetName: string) => void;
}

export function isCompositionStore(store: ControlStore<object>): store is CompositionStore {
  return 'getPreset' in store && 'loadPreset' in store && 'seed' in store;
}

export type SeedFields = (
  entry: StackEntry,
  props: Record<string, unknown>,
) => Record<string, unknown>;

export function createCompositionStore(
  composition: Composition,
  defaults: CompositionDefaults,
  seed: SeedFields = (_entry, props) => props,
): CompositionStore {
  const loadedProps = (presetName: string): CompositionState => {
    const state = presetProps(composition, defaults, presetName);

    return Object.fromEntries(
      composition.stack.map((entry) => [entry.id, seed(entry, state[entry.id] ?? {})]),
    );
  };

  return { ...createPresetStore(composition.defaultPresetName, loadedProps), seed };
}

export function createPresetStore<T extends object>(
  initial: string,
  loadedProps: (name: string) => T,
  options?: { preserveSharing?: boolean },
) {
  let preset = initial;
  const store = createControlStore(loadedProps(preset), options);

  return {
    ...store,
    getPreset: () => preset,
    loadPreset: (presetName: string) => {
      const loaded = loadedProps(presetName);

      preset = presetName;
      store.load(loaded);
    },
  };
}
