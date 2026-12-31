import { expect, it } from 'vitest';

import { mineralVeins } from '../tidal-stone-copy/patterns';
import { waves } from '../waves';
import { ridgePattern as ridges } from './pattern';

it('keeps the ridge field shared and cloneable across three different uses', () => {
  const options = { scale: 1.25, waviness: 0.65, speed: 1 };
  const field = ridges(options);
  const colors = ['#151515', '#e8e8e8'] as const;
  const width = waves({ frequency: 1, speed: 0.5, amplitude: 0.2 }).band(180).remap(0, 0.1);
  const { color, size, surface } = structuredClone({
    color: field.palette(colors),
    size: field.remap(8, 1),
    surface: mineralVeins(field, { level: 0.25, frequency: 16, strength: 0.28, width }).palette(
      colors,
    ),
  });

  expect(color.ridges).toEqual({ kind: 'ridges', options });
  expect(size).toEqual({ ridges: color.ridges, min: 8, max: 1 });
  expect(size.ridges).toBe(color.ridges);
  expect(surface.field.options).toBe(color.ridges.options);
});
