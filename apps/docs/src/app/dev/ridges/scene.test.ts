import { expect, it } from 'vitest';

import { printField } from '../field-scene';
import { ridgeDefaults, ridgeScene } from './scene';

it('copies one ridge field with an independently reversible diameter range', () => {
  const scene = ridgeScene({ ...ridgeDefaults, scale: 2, waviness: 0.35, valley: 9, peak: 1 });
  const source = printField(scene, 'together');

  expect(source.match(/ridges\(/g)).toHaveLength(1);
  expect(source).toContain('ridges({ scale: 2, waviness: 0.35, speed: 2 })');
  expect(source).toContain('folds.palette(');
  expect(source).toContain('folds.remap(9, 1)');
  expect(source).not.toMatch(/mineralVeins|waves|three\/tsl|@\//);
  expect(printField(scene, 'fill')).not.toMatch(/DotField|remap\(/);
  expect(printField(scene, 'dots')).not.toMatch(/Fill|palette\(/);
});
