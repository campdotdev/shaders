import { expect, expectTypeOf, it } from 'vitest';

import { normalizePath } from '@/components/controls/store';
import type { ControlsOfEntry } from '@/compositions/define';
import { presetNames } from '@/compositions/store';

import type { Surface } from '../tidal-stone-copy/patterns';
import { createEditor, documents, patternStack } from './editor';
import { printStack } from './print';

function open(slug: string) {
  const scene = documents.find((item) => item.slug === slug);

  if (!scene) throw new Error(slug);
  const store = createEditor(scene);
  const source = () => printStack(scene.title, patternStack(store.getSnapshot()));

  return { store, source };
}

it('edits the shared ridge once without changing the previous snapshot', () => {
  const { store, source } = open('ridges');
  const field = normalizePath('surface.color.ridges');
  const before = store.getAtPath(field);

  store.setAtPath([...field, 'options', 'scale'], 3);
  expect(store.getAtPath(normalizePath('dots.size.ridges'))).toBe(store.getAtPath(field));
  expect(store.getAtPath(normalizePath('dots.size.ridges.options.scale'))).toBe(3);
  expect(before).toMatchObject({ options: { scale: 1.25 } });
  expect(source().match(/ridges\(/g)).toHaveLength(1);
  expect(source()).toContain('folds.remap(0.5, 9)');
});

it('keeps shared waves linked when editing either consumer', () => {
  const { store, source } = open('tide');

  store.setAtPath(normalizePath('dots.size.wave.frequency'), 3);
  expect(store.getAtPath(normalizePath('surface.color.wave.frequency'))).toBe(3);
  expect(source().match(/waves\(/g)).toHaveLength(1);
  expect(source()).toContain('tide.below().palette');
  expect(source()).toContain('tide.band(180).remap');
});

it('targets a numeric wave argument five levels deep and resets the selected preset', () => {
  type Slider = Extract<ControlsOfEntry<'surface', { color: Surface }>, { kind: 'slider' }>;
  expectTypeOf<'color.options.width.wave.frequency'>().toExtend<Slider['path']>();
  expectTypeOf<'color.options.width.wave'>().not.toExtend<Slider['path']>();
  expectTypeOf<'color.colors.4'>().not.toExtend<Slider['path']>();
  const { store, source } = open('tidal-stone');

  store.loadPreset('Amber');
  const amber = source();
  const path = normalizePath('surface.color.options.width.wave.frequency');

  store.setAtPath(path, 4);
  expect(source()).toContain('frequency: 4');
  expect(() => store.setAtPath(path, { frequency: 3 })).toThrow();
  expect(() => store.loadPreset('missing')).toThrow();
  expect(store.getPreset()).toBe('Amber');
  store.reset();
  expect(source()).toBe(amber);
  expect(store.getAtPath(path)).toBe(1.4);
});

it('omits zero-strength Bloom from both the preview and copy', () => {
  const { store, source } = open('wave-lines');

  store.loadPreset('Halo');
  expect(source()).toContain('<Bloom');
  store.setAtPath(['bloom', 'strength'], 0);
  expect(patternStack(store.getSnapshot()).map((entry) => entry.component)).toEqual(['Lines']);
  expect(source()).not.toContain('Bloom');
  store.loadPreset('Noise');
  expect(source()).toContain('noisePath(');
});

it.each(documents)('$title has cloneable presets and every control edits a literal', (scene) => {
  const { store, source } = open(scene.slug);

  for (const name of presetNames(scene)) {
    store.loadPreset(name);
    const original = source();

    patternStack(store.getSnapshot(), true);
    expect(source()).toBe(original);
    for (const control of scene.controls) {
      const path = [control.entry, ...normalizePath(control.path)];
      const previous = store.getAtPath(path);

      if (control.kind === 'slider') {
        store.setAtPath(path, previous === control.max ? control.min : control.max);
      } else if (control.kind === 'color') {
        store.setAtPath(path, '#abcdef');
      }
      expect(source()).not.toBe(original);
      store.reset();
      expect(source()).toBe(original);
    }
  }
});

it.each([
  ['tide', 'dots.size.max', 'surface.color.colors'],
  ['ridges', 'dots.size.max', 'surface.color.colors'],
  ['wave-lines', 'bands.width', 'bands.layers'],
  ['tidal-stone', 'surface.color.options.width.max', 'surface.color.colors'],
])('keeps unaffected arrays stable when editing %s', (slug, target, unchanged) => {
  const { store } = open(slug);
  const path = normalizePath(unchanged);
  const before = store.getAtPath(path);

  store.setAtPath(normalizePath(target), 0.05);
  expect(store.getAtPath(path)).toBe(before);
  const [entry] = patternStack(store.getSnapshot(), true);

  if (entry?.component === 'Fill') expect(entry.props.color.colors).toBe(before);
  else if (entry?.component === 'Lines') expect(entry.props.layers).toBe(before);
  else throw new Error('Expected Fill or Lines');
});
