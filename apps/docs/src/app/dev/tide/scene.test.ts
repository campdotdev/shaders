import { describe, expect, it } from 'vitest';

import { printField } from '../field-scene';
import { waves } from '../waves';
import { initial, sharedTide } from './scene';

describe('Shared tide', () => {
  it('keeps a single wave when cloning the finished color and diameter patterns', () => {
    const options = { frequency: 1, amplitude: 0.2, speed: 0.5 };
    const tide = waves(options);
    const colors = ['#10123e', '#0042a1'] as const;
    const { color, size } = structuredClone({
      color: tide.below().palette(colors),
      size: tide.band(180).remap(1, 8),
    });

    expect(color).toEqual({ wave: options, colors });
    expect(size).toEqual({ wave: options, pixels: 180, min: 1, max: 8 });
    expect(size.wave).toBe(color.wave);
  });
});

it('copies one editable wave and only the consumers visible in the preview', () => {
  const scene = sharedTide({ ...initial, frequency: 1.75, pixels: 96, diameter: 7 });
  const source = printField(scene, 'together');

  expect(source.match(/waves\(/g)).toHaveLength(1);
  expect(source).toContain('waves({ frequency: 1.75, amplitude: 0.2, speed: 0.5 })');
  expect(source).toContain('tide.below().palette(');
  expect(source).toContain('tide.band(96).remap(1, 7)');
  expect(source).not.toMatch(/three\/tsl|@\//);
  expect(printField(scene, 'fill')).not.toMatch(/DotField|band\(/);
  expect(printField(scene, 'dots')).not.toMatch(/Fill|below\(/);
});

it('keeps Lines on the same wave as Fill and Dot Field through cloning and copying', () => {
  const scene = structuredClone(sharedTide(initial));
  const source = printField(scene, 'lines');

  expect(source).toContain('const path = tide.stagger(0');
  expect(source.match(/waves\(/g)).toHaveLength(1);
  expect(source).toContain('tide.below().palette(');
  expect(source).toContain('tide.band(180).remap(1, 8)');
  expect(source).toContain('<Lines');
  expect(printField(scene, 'together')).not.toContain('<Lines');
});

it('copies the shape and motion overrides alongside the mapped diameter', () => {
  const scene = sharedTide(initial);
  const dots = {
    ...scene.dots,
    shape: 'cross',
    amplitude: 0.2,
    speed: 0,
    center: [0.25, 0.75],
    decay: undefined,
  } as const;
  const source = printField({ ...scene, dots }, 'together');

  expect(source).toContain('shape="cross"');
  expect(source).toContain('amplitude={0.2}');
  expect(source).toContain('speed={0}');
  expect(source).toContain('center={[0.25, 0.75]}');
  expect(source).not.toContain('decay=');
  expect(source.match(/waves\(/g)).toHaveLength(1);
  expect(source.match(/size=\{size\}/g)).toHaveLength(1);
});
