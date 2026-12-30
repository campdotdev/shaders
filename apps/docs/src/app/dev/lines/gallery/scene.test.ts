import { describe, expect, it } from 'vitest';

import { copyReact, preset } from './scene';

describe('Wave Lines Gallery composition', () => {
  it('copies an editable path and rim with no dependency on the original shader', () => {
    const source = copyReact(preset('Glacier'));

    expect(source.match(/\bimport\b/g)).toHaveLength(1);
    expect(source).toContain("from '@camp-dev/shaders'");
    expect(source).toContain('waves({ frequency: 1, amplitude: 0.2, speed: 0.5 }).stagger(0.35)');
    expect(source).toContain('edgeGlow({ width: 2, softness: 0.75, intensity: 1 })');
    expect(source).toContain('<Lines');
    expect(source).toContain('path={tide}');
    expect(source).toContain('edge={rim}');
    expect(source).toContain('width={0.075}');
    expect(source).not.toMatch(/Bloom|<WaveLines|three\/tsl|@\//);
  });

  it('prints custom line widths and omits an unassigned rim independently of Bloom', () => {
    const settings = preset('Halo');

    delete settings.bands.edge;
    settings.bands.layers = [
      { colors: ['#fff', '#ccc'], width: 0.025 },
      { colors: ['#0088ff'], width: 0.075 },
    ];
    const source = copyReact(settings);

    expect(source).toContain("{ colors: ['#fff', '#ccc'], width: 0.025 }");
    expect(source).toContain("{ colors: ['#0088ff'], width: 0.075 }");
    expect(source).not.toMatch(/edgeGlow|edge=|const rim/);
    expect(source).toContain('<Bloom strength={0.05} threshold={0.02} radius={0.95} />');
    expect(copyReact(preset('Halo'))).toContain('edge={rim}');
  });
});
