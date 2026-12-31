import { describe, expect, it } from 'vitest';

import { printStack } from '../pattern-gallery/print';
import { ridgePattern as ridges } from '../ridges/pattern';
import { waves } from '../waves';
import { mineralVeins } from './patterns';
import { presets, printStone, tidalStone } from './scene';

describe('Tidal Stone copy', () => {
  it('keeps the path from wave to seam width visible in the React', () => {
    const source = printStone(tidalStone(presets.default));

    expect(source).toContain("from '@camp-dev/shaders'");
    expect(source.match(/\bimport\b/g)).toHaveLength(1);
    expect(source).toContain('waves({ frequency: 0.85, amplitude: 0.5, speed: 0.15 }).band(180)');
    expect(source).toContain('ridges({ scale: 1.25, waviness: 0.65 })');
    expect(source).toContain('mineralVeins(stone, {');
    expect(source).toContain('width: tide.remap(0.001, 0.025)');
    expect(source).toContain('}).palette([');
    expect(source).toContain('<Fill color={surface} />');
  });

  it('prints the pattern passed to Fill, including changes outside the controls', () => {
    const tide = waves({ frequency: 1.7, amplitude: 0.6, speed: 1 }).band(75);
    const stone = ridges({ scale: 2, waviness: 0.4 });
    const surface = mineralVeins(stone, {
      width: tide.remap(0.005, 0.03),
      level: 0.1,
      frequency: 12,
      strength: 0.35,
    }).palette(['#000000', '#ab12cd']);

    const source = printStone(surface);

    expect(source).toContain('waves({ frequency: 1.7, amplitude: 0.6, speed: 1 }).band(75)');
    expect(source).toContain('ridges({ scale: 2, waviness: 0.4 })');
    expect(source).toContain('width: tide.remap(0.005, 0.03)');
    expect(source).toContain('level: 0.1');
    expect(source).toContain('frequency: 12');
    expect(source).toContain('strength: 0.35');
    expect(source).toContain(".palette(['#000000', '#ab12cd'])");
  });
});

it('shares a wave between Lines and seam width in either order without linking independent waves', () => {
  const color = tidalStone(presets.default);
  const options = color.options.width.wave;
  const fill = { component: 'Fill', props: { color } } as const;
  const lines = (path = waves(options).stagger(0)) =>
    ({ component: 'Lines', props: { path, layers: [{ colors: color.colors }] } }) as const;

  for (const stack of [
    [lines(), fill],
    [fill, lines()],
  ]) {
    const source = printStack('Stone', stack);

    expect(source.match(/waves\(/g)).toHaveLength(1);
    expect(source).toContain('tide.stagger(0');
    expect(source).toContain('tide.band(180)');
  }

  const independent = lines(waves({ ...options }).stagger(0));

  expect(printStack('Stone', [independent, fill]).match(/waves\(/g)).toHaveLength(2);
});
