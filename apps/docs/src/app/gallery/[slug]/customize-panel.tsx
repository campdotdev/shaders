'use client';

import { useMemo, useSyncExternalStore } from 'react';

import {
  ColorInput,
  ControlPanel,
  NumberInput,
  Section,
  SelectInput,
  SliderInput,
} from '@/components/controls';
import { PathPrefixProvider } from '@/components/controls/context';
import { SelectField } from '@/components/controls/SelectInput';
import { normalizePath } from '@/components/controls/store';
import type { Composition, CompositionControl } from '@/compositions/define';
import { type CompositionStore, type PresetList, presetNames } from '@/compositions/store';

import { useLoadedPreset } from './use-loaded-preset';

type EditorStore = Pick<CompositionStore, 'subscribe' | 'getPreset' | 'loadPreset' | 'getAtPath'>;

export function CustomizePanel({
  composition,
  store,
}: {
  composition: PresetList & Pick<Composition, 'controls'>;
  store: EditorStore;
}) {
  return (
    <ControlPanel title="Customize">
      <PresetPicker composition={composition} store={store} />
      {composition.controls.length === 0 ? null : (
        <Section title="Controls">
          {composition.controls.map((control) => (
            <CuratedControl
              control={control}
              key={JSON.stringify([control.entry, control.path])}
              store={store}
            />
          ))}
        </Section>
      )}
    </ControlPanel>
  );
}

function PresetPicker({ composition, store }: { composition: PresetList; store: EditorStore }) {
  const preset = useLoadedPreset(store);
  const options = presetNames(composition).map((name) => ({
    label: name,
    value: name,
  }));

  return (
    <SelectField label="Preset" onValueChange={store.loadPreset} options={options} value={preset} />
  );
}

function CuratedControl({ control, store }: { control: CompositionControl; store: EditorStore }) {
  const target = useMemo(
    () => [control.entry, ...normalizePath(control.path)],
    [control.entry, control.path],
  );
  const read = () => {
    try {
      store.getAtPath(target);

      return true;
    } catch {
      return false;
    }
  };
  const present = useSyncExternalStore(store.subscribe, read, read);

  if (!present) return null;

  return (
    <PathPrefixProvider segments={[control.entry]}>
      <CuratedInput control={control} />
    </PathPrefixProvider>
  );
}

function CuratedInput({ control }: { control: CompositionControl }) {
  const { path } = control;

  switch (control.kind) {
    case 'slider':
      return (
        <SliderInput
          label={control.label}
          max={control.max}
          min={control.min}
          path={path}
          step={control.step}
        />
      );
    case 'number':
      return (
        <NumberInput
          label={control.label}
          max={control.max}
          min={control.min}
          path={path}
          step={control.step}
        />
      );
    case 'select':
      return <SelectInput label={control.label} options={control.options} path={path} />;
    case 'color':
      return <ColorInput label={control.label} path={path} />;
  }
}
