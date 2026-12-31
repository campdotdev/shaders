import { expect, it } from 'vitest';

import { printStack } from '../pattern-gallery/print';
import { ridgePattern as ridges } from '../ridges/pattern';
import { depthGlow, folds } from './patterns';

it('keeps a shared light editable when changing the depth pattern', () => {
  const glow = depthGlow({ colors: ['#ffe4cc', '#ff716b'], intensity: 0.88 });
  const fabric = folds({ density: 3.6, billow: 1 });
  const crystal = ridges({ scale: 0.8, waviness: 0.3, speed: 2 });
  const [silk, stone] = structuredClone([
    fabric.illuminate(glow),
    crystal.illuminate(glow),
  ] as const);

  expect(silk.light).toBe(stone.light);
  expect(stone.pattern).toEqual(crystal.remap(0, 1).ridges);

  for (const color of [silk, stone]) {
    const source = printStack('Illuminated', [{ component: 'Fill', props: { color } }]);

    expect(source.match(/\bimport\b/g)).toHaveLength(1);
    expect(source).toContain("from '@camp-dev/shaders'");
    expect(source).toContain("depthGlow({ colors: ['#ffe4cc', '#ff716b'], intensity: 0.88 })");
    expect(source).toContain(
      color === silk
        ? 'folds({ density: 3.6, billow: 1 })'
        : 'ridges({ scale: 0.8, waviness: 0.3, speed: 2 })',
    );
    expect(source).toContain('<Fill color={pattern.illuminate(glow)} />');
  }
});

it('prints one ridge declaration for lighting and dot sizes', () => {
  const crystal = ridges({ scale: 0.8, waviness: 0.3, speed: 2 });
  const glow = depthGlow({ intensity: 0 });
  const source = printStack('Crystal', [
    { component: 'Fill', props: { color: crystal.illuminate(glow) } },
    { component: 'DotField', props: { size: crystal.remap(1, 6), color: '#ffffff', spacing: 12 } },
  ]);

  expect(source.match(/\bridges\(/g)).toHaveLength(1);
  expect(source).toContain('depthGlow({ intensity: 0 })');
  expect(source).toContain('pattern.remap(1, 6)');
});

it('keeps the folds import available when another pattern sizes the dots', () => {
  const source = printStack('Silk', [
    { component: 'Fill', props: { color: folds().illuminate(depthGlow()) } },
    {
      component: 'DotField',
      props: {
        size: ridges({ scale: 1, waviness: 0.3 }).remap(1, 6),
        color: '#ffffff',
        spacing: 12,
      },
    },
  ]);

  expect(source).toContain('const pattern = folds(');
  expect(source).not.toContain('const folds =');
});
