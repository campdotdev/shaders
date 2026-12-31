import { type PrintableEntry, printStack } from '../../pattern-gallery/print';
import type { VoronoiProps } from '../edge/voronoi';
import { pausedPath } from '../paths';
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

function activeBloom(settings: WaveSettings) {
  return settings.bloom.strength > 0 ? { ...bloom, props: settings.bloom } : undefined;
}

export function activeStack(settings: WaveSettings, paused = false) {
  const { path } = settings.bands;
  const props = paused ? { ...settings.bands, path: pausedPath(path) } : settings.bands;
  const source = { ...bands, props };
  const effect = activeBloom(settings);

  return effect ? [source, effect] : [source];
}

interface EdgeScene {
  cells: VoronoiProps | undefined;
  bands: WaveSettings['bands'] | undefined;
}

export function printLines(settings: WaveSettings | EdgeScene) {
  if ('bloom' in settings) return printStack(composition.title, activeStack(settings));

  const stack: PrintableEntry[] = [];

  if (settings.cells) stack.push({ component: 'Voronoi', props: settings.cells });
  if (settings.bands) stack.push({ component: 'Lines', props: settings.bands });

  return printStack(settings.cells ? 'Cell Edges' : composition.title, stack);
}
