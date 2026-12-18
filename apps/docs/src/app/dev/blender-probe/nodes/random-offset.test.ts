import { describe, expect, it } from 'vitest';

import { randomVec3Offset } from './random-offset';

describe('randomVec3Offset', () => {
  it('rounds 100 + h * 100 once, as Cycles does', () => {
    expect(randomVec3Offset(3)).toEqual([
      165.44528198242188, 162.76821899414062, 193.4084014892578,
    ]);
    expect(randomVec3Offset(4)).toEqual([
      155.58091735839844, 177.15463256835938, 138.14002990722656,
    ]);
  });
});
