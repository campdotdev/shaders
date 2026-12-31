import type { DotFieldProps } from '@camp-dev/shaders';

import type { LiteralPropsOf } from '@/compositions/define';
import { printScene } from '@/compositions/generate';
import { INDENT, printAttribute, printElement, printFlat } from '@/lib/print-jsx';

import type { FoldColor, FoldField, FoldSize, Illuminated } from '../illuminated-fabric/patterns';
import type { VoronoiProps } from '../lines/edge/voronoi';
import type { BandPath } from '../lines/paths';
import type { RidgeField, RidgeSize } from '../ridges/pattern';
import type { Surface } from '../tidal-stone-copy/patterns';
import type { WaveOptions, WaveWidth } from '../waves';
import type { patternStack } from './editor';

type PreviewLayer = ReturnType<typeof patternStack>[number];
type PrintableDots = Omit<LiteralPropsOf<DotFieldProps>, 'color' | 'dotSize' | 'spacing'> &
  (
    | Extract<PreviewLayer, { component: 'DotField' }>['props']
    | { size: FoldSize | number; color: FoldColor | string; spacing: number }
  );

export type PrintableLayer =
  | Exclude<PreviewLayer, { component: 'DotField' }>
  | { component: 'Fill'; props: { color: Illuminated } }
  | { component: 'DotField'; props: PrintableDots }
  | { component: 'Voronoi'; props: VoronoiProps };

function waveOf({ component, props }: PrintableLayer) {
  if (component === 'Lines' && props.path.kind === 'waves') return props.path.options;
  if (component === 'DotField' && typeof props.size === 'object' && 'wave' in props.size)
    return props.size.wave;
  if (component === 'Fill') {
    if ('wave' in props.color) return props.color.wave;
    if ('field' in props.color) return props.color.options.width.wave;
  }

  return undefined;
}

export function printStack(title: string, stack: readonly PrintableLayer[]) {
  const inputs = stack.map(waveOf);
  const usesFolds = stack.some(
    ({ component, props }) =>
      (component === 'Fill' && 'light' in props.color && props.color.pattern.kind === 'folds') ||
      (component === 'DotField' &&
        (typeof props.color === 'object' ||
          (typeof props.size === 'object' && 'folds' in props.size))),
  );
  const imports = new Set<string>();
  const declarations: string[] = [];
  const names = new Map<object, string>();
  const indent = INDENT.repeat(3);
  const inner = indent + INDENT;

  function declare(key: object, name: string, expression: string) {
    const existing = names.get(key);

    if (existing !== undefined) return existing;
    const id = [...names.values()].includes(name) ? name + String(names.size + 1) : name;

    names.set(key, id);
    declarations.push(`const ${id} = ${expression};`);

    return id;
  }

  function waves(wave: WaveOptions, inline = false) {
    const expression = `waves(${printFlat(wave)})`;

    imports.add('waves');

    if (inline && inputs.indexOf(wave) === inputs.lastIndexOf(wave)) return expression;

    return declare(wave, 'tide', expression);
  }

  function printPath(path: BandPath) {
    const shift = printFlat(path.stagger);

    if (path.kind === 'noisePath') return `noisePath(${printFlat(path.options)}).stagger(${shift})`;

    return `${waves(path.options, true)}.stagger(${shift}, ${printFlat({ breathing: path.breathing })})`;
  }

  function ridges(field: RidgeField, name = usesFolds ? 'field' : 'folds') {
    imports.add('ridges');

    return declare(field, name, `ridges(${printFlat(field.options)})`);
  }

  function fabric(field: FoldField) {
    imports.add('folds');

    return declare(field, 'fabric', `folds(${printFlat(field.options)})`);
  }

  function ink(color: FoldColor | string) {
    if (typeof color === 'string') return printAttribute('color', color);
    const name = declare(
      color,
      'ink',
      `${fabric(color.folds)}.palette(${printFlat(color.colors)})`,
    );

    return `color={${name}}`;
  }

  function remap(size: WaveWidth | RidgeSize | FoldSize, band?: string) {
    if ('folds' in size)
      return `${fabric(size.folds)}.remap(${printFlat(size.min)}, ${printFlat(size.max)})`;

    const input =
      band ??
      ('wave' in size
        ? `${waves(size.wave)}.band(${printFlat(size.pixels)})`
        : ridges(size.ridges));

    return `${input}.remap(${printFlat(size.min)}, ${printFlat(size.max)})`;
  }

  function veins(color: Surface) {
    imports.add('mineralVeins');
    const { width, ...options } = color.options;

    const wave = waves(width.wave, true);
    const band = declare(
      width,
      names.has(width.wave) ? 'band' : 'tide',
      `${wave}.band(${printFlat(width.pixels)})`,
    );

    return [
      `mineralVeins(${ridges(color.field, 'stone')}, {`,
      ...Object.entries(options).map(([key, value]) => `  ${key}: ${printFlat(value)},`),
      `  width: ${remap(width, band)},`,
      '})',
    ].join('\n');
  }

  function printDots({ color, size, ...style }: PrintableDots) {
    const attributes = [ink(color)];

    for (const [key, value] of Object.entries<unknown>(style)) {
      if (value !== undefined) attributes.push(printAttribute(key, value));
    }
    const name = typeof size === 'number' ? printFlat(size) : declare(size, 'size', remap(size));

    return `${indent}<DotField ${attributes.join(' ')} size={${name}} />`;
  }

  function edgedSource({
    component,
    props,
  }: Extract<PrintableLayer, { component: 'Lines' | 'Voronoi' }>) {
    const { edge, ...style } = props;
    const attributes: string[] = [];

    if (component === 'Lines') {
      const { path } = props;

      imports.add(path.kind);
      attributes.push(`${inner}path={${declare(path, 'path', printPath(path))}}`);
    }
    if (edge) {
      imports.add('edgeGlow');
      const rim = declare(edge, 'rim', `edgeGlow(${printFlat(edge.options)})`);

      attributes.push(`${inner}edge={${rim}}`);
    }
    for (const [key, value] of Object.entries(style)) {
      if (key !== 'path' && value !== undefined) attributes.push(printAttribute(key, value, inner));
    }

    return [`${indent}<${component}`, ...attributes, `${indent}/>`].join('\n');
  }

  const elements = stack.map((layer) => {
    const { component, props } = layer;

    imports.add(component);
    switch (component) {
      case 'Fill': {
        const { color } = props;

        if ('light' in color) {
          const { pattern, light } = color;

          imports.add(pattern.kind);
          imports.add(light.kind);
          const shape = declare(
            pattern,
            'pattern',
            `${pattern.kind}(${printFlat(pattern.options)})`,
          );
          const glow = declare(light, 'glow', `${light.kind}(${printFlat(light.options)})`);

          return `${indent}<Fill color={${shape}.illuminate(${glow})} />`;
        }

        let input: string;

        if ('field' in color) {
          input = veins(color);
        } else {
          input = 'wave' in color ? `${waves(color.wave)}.below()` : ridges(color.ridges);
        }
        const name = declare(color, 'surface', `${input}.palette(${printFlat(color.colors)})`);

        return `${indent}<Fill color={${name}} />`;
      }
      case 'DotField':
        return printDots(props);
      case 'Voronoi':
      case 'Lines':
        return edgedSource(layer);
      case 'Bloom':
        return printElement(component, Object.entries(props), indent);
    }
  });

  return printScene({
    title,
    imports: [...imports],
    declarations: declarations.length ? [...declarations, ''] : [],
    elements,
  });
}
