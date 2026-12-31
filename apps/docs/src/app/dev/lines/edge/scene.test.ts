import { describe, expect, it } from 'vitest';

import { printLines } from '../gallery/scene';
import { edgeScene, initial } from './scene';

describe('Edge Glow on Voronoi', () => {
  it('shares one editable rim between both Sources', () => {
    const scene = edgeScene('together', { ...initial, width: 3, intensity: 0.7 });
    const source = printLines(scene);

    expect(scene.cells?.edge).toBe(scene.bands?.edge);
    expect(source.match(/edgeGlow\(/g)).toHaveLength(1);
    expect(source).toContain('const rim = edgeGlow({ width: 3, softness: 0.75, intensity: 0.7 })');
    expect(source.match(/edge=\{rim\}/g)).toHaveLength(2);
    expect(source.indexOf('<Voronoi')).toBeLessThan(source.indexOf('<Lines'));
    expect(source).not.toMatch(/glow=|Bloom|three\/tsl|@\//);
  });

  it('keeps a zero-intensity edge distinct from the built-in glow', () => {
    const cells = printLines(edgeScene('cells', { ...initial, intensity: 0 }));
    const original = printLines(edgeScene('original', initial));

    expect(cells).toContain('intensity: 0');
    expect(cells).toContain('edge={rim}');
    expect(cells).not.toMatch(/Lines|waves|path=/);
    expect(original).toContain('<Voronoi');
    expect(original).not.toMatch(/edgeGlow|edge=|rim|Lines/);
    expect(printLines(edgeScene('lines', initial))).not.toContain('Voronoi');
  });
});
