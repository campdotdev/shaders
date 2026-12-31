import { type PrintableEntry, printStack } from './pattern-gallery/print';
import type { ridgeScene } from './ridges/scene';
import type { sharedTide } from './tide/scene';

export type FieldScene = ReturnType<typeof sharedTide | typeof ridgeScene>;

const views = [
  ['together', 'Together'],
  ['fill', 'Fill'],
  ['dots', 'Dot Field'],
] as const;

const tideViews = [...views, ['lines', 'With Lines']] as const;

export type FieldView = (typeof tideViews)[number][0];

export function fieldViews(scene: FieldScene) {
  return 'lines' in scene ? tideViews : views;
}

export function fieldStack(scene: FieldScene, view: FieldView) {
  const { color, dots } = scene;
  const stack: Array<Extract<PrintableEntry, { component: 'Lines' | 'Fill' | 'DotField' }>> = [];

  if (view !== 'dots') stack.push({ component: 'Fill', props: { color } });
  if (view !== 'fill') stack.push({ component: 'DotField', props: dots });
  if (view === 'lines' && 'lines' in scene) stack.push({ component: 'Lines', props: scene.lines });

  return stack;
}

export function printField(scene: FieldScene, view: FieldView) {
  return printStack('wave' in scene.color ? 'Shared Tide' : 'Ridge Field', fieldStack(scene, view));
}
