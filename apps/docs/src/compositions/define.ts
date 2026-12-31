import type { ComponentProps } from 'react';

import type { AnimatableSignal } from '@camp-dev/shaders';

import type { COMPONENT_MAP } from './component-map';

type ComponentMap = typeof COMPONENT_MAP;

export type ComponentName = keyof ComponentMap;

type LiteralOf<T> = T extends (...args: never[]) => unknown
  ? never
  : T extends AnimatableSignal<unknown>
    ? never
    : T extends readonly unknown[]
      ? { readonly [K in keyof T]: LiteralOf<T[K]> }
      : T extends object
        ? { readonly [K in keyof T]: LiteralOf<T[K]> }
        : T;

export type LiteralPropsOf<Props> = {
  readonly [K in keyof Props as [LiteralOf<NonNullable<Props[K]>>] extends [never]
    ? never
    : K]?: LiteralOf<NonNullable<Props[K]>>;
};

type LiteralProps<N extends ComponentName> = LiteralPropsOf<ComponentProps<ComponentMap[N]>>;

export type StackEntry = {
  [N in ComponentName]: {
    readonly id: string;
    readonly component: N;
    readonly props: LiteralProps<N>;
  };
}[ComponentName];

interface DocumentEntry {
  readonly id: string;
  readonly component: string;
  readonly props: object;
}

type InputsOf<Entry extends DocumentEntry> = Entry['component'] extends ComponentName
  ? LiteralProps<Entry['component']>
  : LiteralPropsOf<Entry['props']>;

type ExactStack<TStack extends readonly DocumentEntry[]> = {
  readonly [I in keyof TStack]: ExactEntry<TStack[I]>;
};

type ExactEntry<Entry> = Entry extends DocumentEntry
  ? {
      readonly id: Entry['id'];
      readonly component: Entry['component'];
      readonly props: InputsOf<Entry> &
        Readonly<Record<Exclude<keyof Entry['props'], keyof InputsOf<Entry>>, never>>;
    }
  : Entry;

interface SceneProps {
  readonly scrollPush?: boolean;
  readonly maxFPS?: number;
}

interface PresetOf<TStack extends readonly DocumentEntry[]> {
  readonly name: string;
  readonly props: {
    readonly [Entry in TStack[number] as Entry['id']]?: InputsOf<Entry>;
  };
}

type MaxPathDepth = 5;

type PathEntries<T, Depth extends unknown[] = []> = Depth['length'] extends MaxPathDepth
  ? never
  : T extends readonly unknown[]
    ? number extends T['length']
      ? PathEntriesUnder<`${number}`, T[number], Depth>
      : { [K in keyof T & `${number}`]: PathEntriesUnder<K, T[K], Depth> }[keyof T & `${number}`]
    : T extends object
      ? { [K in keyof T & string]-?: PathEntriesUnder<K, NonNullable<T[K]>, Depth> }[keyof T &
          string]
      : never;

type PathEntriesUnder<Key extends string, Value, Depth extends unknown[]> =
  | [Key, Value]
  | (PathEntries<Value, [...Depth, unknown]> extends infer Sub
      ? Sub extends [infer SubPath extends string, infer SubValue]
        ? [`${Key}.${SubPath}`, SubValue]
        : never
      : never);

type NumberPaths<Props> =
  PathEntries<Props> extends infer Entry
    ? Entry extends [infer Path, infer Value]
      ? [Extract<Value, number>] extends [never]
        ? never
        : Path
      : never
    : never;

type SelectPaths<Props> =
  PathEntries<Props> extends infer Entry
    ? Entry extends [infer Path, infer Value]
      ? [Value] extends [string]
        ? string extends Value
          ? never
          : Path
        : never
      : never
    : never;

type ColorPaths<Props> =
  PathEntries<Props> extends infer Entry
    ? Entry extends [infer Path, infer Value]
      ? [Value] extends [string]
        ? string extends Value
          ? Path
          : never
        : never
      : never
    : never;

type ValueAt<Props, Path> = Extract<PathEntries<Props>, [Path, unknown]>[1];

interface ControlBase<Id extends string, Path extends string> {
  readonly entry: Id;
  readonly path: Path;
  readonly label: string;
}

interface RangeControl<Id extends string, Path extends string> extends ControlBase<Id, Path> {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

interface SliderControl<
  Id extends string = string,
  Path extends string = string,
> extends RangeControl<Id, Path> {
  readonly kind: 'slider';
}

interface NumberControl<
  Id extends string = string,
  Path extends string = string,
> extends RangeControl<Id, Path> {
  readonly kind: 'number';
}

interface SelectControl<
  Id extends string = string,
  Path extends string = string,
  Value extends string = string,
> extends ControlBase<Id, Path> {
  readonly kind: 'select';
  readonly options: ReadonlyArray<{ readonly label: string; readonly value: Value }>;
}

interface ColorControl<
  Id extends string = string,
  Path extends string = string,
> extends ControlBase<Id, Path> {
  readonly kind: 'color';
}

export type CompositionControl = SliderControl | NumberControl | SelectControl | ColorControl;

type SelectControlsOf<Id extends string, Props> = {
  [Path in SelectPaths<Props> & string]: SelectControl<
    Id,
    Path,
    Extract<ValueAt<Props, Path>, string>
  >;
}[SelectPaths<Props> & string];

export type ControlsOfEntry<Id extends string, Props> =
  | SliderControl<Id, NumberPaths<Props> & string>
  | NumberControl<Id, NumberPaths<Props> & string>
  | ColorControl<Id, ColorPaths<Props> & string>
  | SelectControlsOf<Id, Props>;

type ControlOf<TStack extends readonly DocumentEntry[]> = TStack[number] extends infer Entry
  ? Entry extends DocumentEntry
    ? ControlsOfEntry<Entry['id'], InputsOf<Entry>>
    : never
  : never;

interface CompositionMetadata {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
}

export interface CompositionDocument<
  TStack extends readonly DocumentEntry[],
> extends CompositionMetadata {
  readonly stack: TStack & NoInfer<ExactStack<TStack>>;
  readonly scene?: SceneProps;
  readonly defaultPresetName: string;
  readonly presets: NoInfer<ReadonlyArray<PresetOf<TStack>>>;
  readonly controls: NoInfer<ReadonlyArray<ControlOf<TStack>>>;
}

export type EntryProps = Readonly<Record<string, unknown>>;

interface CompositionPreset {
  readonly name: string;
  readonly props: Readonly<Record<string, EntryProps | undefined>>;
}

export interface Composition extends CompositionMetadata {
  readonly stack: readonly StackEntry[];
  readonly scene?: SceneProps;
  readonly defaultPresetName: string;
  readonly presets: readonly CompositionPreset[];
  readonly controls: readonly CompositionControl[];
}

export function defineComposition<const TStack extends readonly StackEntry[]>(
  document: CompositionDocument<TStack>,
): Composition {
  return document;
}
