import { printScene } from '@/compositions/generate';
import { INDENT, printAttribute, printElement, printFlat } from '@/lib/print-jsx';

import { composition, type WaveSettings } from './composition';

const [bands, bloom] = composition.stack;

export function preset(name: string): WaveSettings {
  const selected = composition.presets.find((item) => item.name === name);

  if (!selected && name !== composition.defaultPresetName) {
    throw new Error(`Unknown Wave Lines preset "${name}".`);
  }

  return {
    bands: { ...bands.props, ...selected?.props.bands },
    bloom: { ...bloom.props, ...selected?.props.bloom },
  };
}

export function activeStack(settings: WaveSettings, paused = false) {
  const { path } = settings.bands;
  const props = paused
    ? { ...settings.bands, path: { ...path, wave: { ...path.wave, speed: 0 } } }
    : settings.bands;
  const source = { ...bands, props };

  return settings.bloom.strength > 0 ? [source, { ...bloom, props: settings.bloom }] : [source];
}

const indent = INDENT.repeat(3);
const attribute = indent + INDENT;

export function copyReact(settings: WaveSettings) {
  const stack = activeStack(settings);
  const { path, edge, ...style } = settings.bands;
  const imports = ['waves', ...stack.map((entry) => entry.component)];
  const declarations = [
    `const tide = waves(${printFlat(path.wave)}).stagger(${printFlat(path.stagger)});`,
  ];

  if (edge) {
    imports.push(edge.kind);
    declarations.push(`const rim = edgeGlow(${printFlat(edge.options)});`);
  }

  const elements = stack.map(({ component, props }) => {
    if (component === 'Bloom') return printElement(component, Object.entries(props), indent);

    return [
      `${indent}<Lines`,
      `${attribute}path={tide}`,
      ...(edge ? [`${attribute}edge={rim}`] : []),
      ...Object.entries(style).map(([name, value]) => printAttribute(name, value, attribute)),
      `${indent}/>`,
    ].join('\n');
  });

  return printScene({
    title: composition.title,
    imports,
    declarations: [...declarations, ''],
    elements,
  });
}
