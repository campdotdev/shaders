import { isRecord } from '@/lib/is-record';
import { fits, INDENT, printAttribute, printElement, printOpeningTag } from '@/lib/print-jsx';
import { roundNumber } from '@/lib/print-literal';

import type { Composition, EntryProps, StackEntry } from './define';
import { type PrintFields, printFields } from './seed-fields';
import {
  type CompositionDefaults,
  type CompositionState,
  type CompositionStore,
  type SeedFields,
  withStopPositions,
} from './store';

interface GenerateInput {
  composition: Composition;
  preset: string;
  state: CompositionState;
  defaults: CompositionDefaults;
  seed?: SeedFields;
  print?: PrintFields;
}

export function generateComposition({
  composition,
  preset,
  state,
  defaults,
  seed = (_entry, props) => props,
  print = (_entry, props) => props,
}: GenerateInput): string {
  const presetOverride = composition.presets.find(({ name }) => name === preset)?.props;
  const componentNames = [...new Set(composition.stack.map(({ component }) => component))];
  const sceneAttributes = Object.entries(composition.scene ?? {})
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1));

  const elementIndent = INDENT.repeat(3);
  const elements = composition.stack.map((entry) => {
    const props: EntryProps = state[entry.id] ?? entry.props;
    const setBy = { ...entry.props, ...presetOverride?.[entry.id] };
    const entryDefaults = withStopPositions(entry.component, defaults[entry.id] ?? {});
    const baseline = renderedWithout(entry, props, entryDefaults, seed);
    const printed = Object.keys(props)
      .filter((name) => shouldPrint(name, props, setBy, baseline))
      .sort();
    const printedProps = print(
      entry,
      Object.fromEntries(printed.map((name) => [name, props[name]])),
    );

    return printElement(
      entry.component,
      printed.map((name) => [name, printedProps[name]] as const),
      elementIndent,
    );
  });

  return printScene({
    title: composition.title,
    imports: componentNames,
    attributes: sceneAttributes.map(([name, value]) => printAttribute(name, value)),
    elements,
  });
}

interface SceneSource {
  title: string;
  imports: string[];
  attributes?: string[];
  declarations?: string[];
  elements: string[];
}

export function printScene({
  title,
  imports,
  attributes = [],
  declarations = [],
  elements,
}: SceneSource): string {
  const exportedName = exportName(title, [...imports, 'ShaderScene', 'ShaderSceneProps']);

  return [
    "'use client';",
    '',
    printImport([...imports, 'ShaderScene', 'type ShaderSceneProps']),
    '',
    ...declarations,
    `export function ${exportedName}(props: Omit<ShaderSceneProps, 'children'>) {`,
    `${INDENT}return (`,
    printOpeningTag('ShaderScene', [...attributes, '{...props}'], INDENT.repeat(2)),
    ...elements,
    `${INDENT.repeat(2)}</ShaderScene>`,
    `${INDENT});`,
    '}',
    '',
  ].join('\n');
}

export function generateFromStore(
  composition: Composition,
  defaults: CompositionDefaults,
  store: CompositionStore,
): string {
  return generateComposition({
    composition,
    preset: store.getPreset(),
    state: store.getSnapshot(),
    defaults,
    seed: store.seed,
    print: printFields,
  });
}

function renderedWithout(
  entry: StackEntry,
  props: EntryProps,
  defaults: EntryProps,
  seed: SeedFields,
): EntryProps {
  const defaulted = Object.keys(defaults);
  const seededDefaults = seed(entry, { ...defaults });
  const current = Object.fromEntries(
    defaulted.filter((name) => name in props).map((name) => [name, props[name]]),
  );

  return {
    ...seed(entry, current),
    ...Object.fromEntries(defaulted.map((name) => [name, seededDefaults[name]])),
  };
}

function shouldPrint(
  name: string,
  props: EntryProps,
  setBy: EntryProps,
  baseline: EntryProps,
): boolean {
  if (props[name] === undefined) return false;
  if (name in setBy) return true;

  return !sameValue(props[name], baseline[name]);
}

function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return roundNumber(a) === roundNumber(b);
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => sameValue(item, b[index]));
  }

  if (isRecord(a) && isRecord(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);

    return [...keys].every((key) => sameValue(a[key], b[key]));
  }

  return a === b;
}

export function pascalCase(title: string): string {
  return title
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word.length > 0)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}

function exportName(title: string, imported: readonly string[]): string {
  const name = pascalCase(title);

  return imported.includes(name) ? `${name}Composition` : name;
}

export function kebabCase(name: string): string {
  return name
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word.length > 0)
    .map((word) => word.toLowerCase())
    .join('-');
}

function printImport(specifiers: readonly string[]): string {
  const sorted = [...specifiers].sort((a, b) =>
    stripType(a).toLowerCase().localeCompare(stripType(b).toLowerCase()),
  );
  const flat = `import { ${sorted.join(', ')} } from '@camp-dev/shaders';`;

  if (fits(flat)) return flat;

  return [
    'import {',
    ...sorted.map((name) => `${INDENT}${name},`),
    "} from '@camp-dev/shaders';",
  ].join('\n');
}

const stripType = (specifier: string) => specifier.replace(/^type /, '');
