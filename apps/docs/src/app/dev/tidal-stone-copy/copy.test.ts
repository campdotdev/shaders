import { describe, expect, it } from 'vitest';

import { waves } from '../waves';
import { mineralVeins, ridges } from './patterns';
import { copyReact, presets, tidalStone } from './scene';

describe('Tidal Stone copy', () => {
  it('keeps the path from wave to seam width visible in the React', () => {
    const source = copyReact(tidalStone(presets.default));

    expect(source).toContain("from '@camp-dev/shaders'");
    expect(source.match(/\bimport\b/g)).toHaveLength(1);
    expect(source).toContain('waves({ frequency: 0.85, amplitude: 0.5, speed: 2 }).band(180)');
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

    const source = copyReact(surface);

    expect(source).toContain('waves({ frequency: 1.7, amplitude: 0.6, speed: 1 }).band(75)');
    expect(source).toContain('ridges({ scale: 2, waviness: 0.4 })');
    expect(source).toContain('width: tide.remap(0.005, 0.03)');
    expect(source).toContain('level: 0.1');
    expect(source).toContain('frequency: 12');
    expect(source).toContain('strength: 0.35');
    expect(source).toContain(".palette(['#000000', '#ab12cd'])");
  });
});
