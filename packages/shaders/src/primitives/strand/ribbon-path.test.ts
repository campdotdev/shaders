import { float, uniform } from 'three/tsl';
import { describe, expect, it } from 'vitest';

import { extrudeStrand } from './extrude-strand.js';
import { ribbonPath, type RibbonPathOptions } from './ribbon-path.js';

const shape: RibbonPathOptions = {
  length: 2,
  width: 0.25,
  swing: 0.15,
  wavelength: 1.2,
  twist: 1,
  twistPhase: 0,
  curl: 0.3,
};

describe('ribbonPath', () => {
  it('returns chainable position and nearSide nodes', () => {
    const ribbon = ribbonPath(float(0.5), float(0.5), float(0.5), float(0), shape);

    expect(typeof ribbon.position.add).toBe('function');
    expect(typeof ribbon.nearSide.mul).toBe('function');
  });

  it('accepts numeric and node inputs', () => {
    const numeric = ribbonPath(0.5, 0.5, 0.5, 0, shape);
    const nodes = ribbonPath(uniform(0.5), uniform(0.5), uniform(0.5), uniform(0), {
      length: uniform(2),
      width: uniform(0.25),
      swing: uniform(0.15),
      wavelength: uniform(1.2),
      twist: uniform(1),
      twistPhase: uniform(0),
      curl: uniform(0.3),
    });

    expect(numeric.position).toBeDefined();
    expect(nodes.nearSide).toBeDefined();
  });

  // TEMPORARY: the tuning rig hands the feel constants in as uniforms.
  // Removed with the rig at the defaults gate.
  it('accepts tuning overrides as numbers and nodes', () => {
    const ribbon = ribbonPath(0.5, 0.5, 0.5, 0, {
      ...shape,
      tuning: { swayShare2: 0.2, wobbleRate: uniform(4) },
    });

    expect(ribbon.position).toBeDefined();
  });

  // extrudeStrand reads a path at three points along the strand. Wrapping
  // ribbonPath in a StrandPath is how the Ribbon and a Mode 2 user draw it.
  it('fits extrudeStrand as a path', () => {
    const time = uniform(0);
    const strand = extrudeStrand(
      (along, across, seed) => ribbonPath(along, across, seed, time, shape).position,
      { strandWidth: 2 },
    );

    expect(strand.position).toBeDefined();
    expect(strand.distance).toBeDefined();
  });
});
