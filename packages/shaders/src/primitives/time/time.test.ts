import { beforeEach, describe, expect, it } from 'vitest';

import {
  resetReducedMotionForTests,
  setReducedMotionPolicy,
} from '../../runtime/reduced-motion/reduced-motion.js';
import { elapsedTime } from './time.js';

describe('gated time', () => {
  beforeEach(() => {
    resetReducedMotionForTests();
    setReducedMotionPolicy('auto');
  });

  it('is a TSL node', () => {
    expect(elapsedTime).toBeDefined();
    expect((elapsedTime as unknown as { isNode?: boolean }).isNode).toBe(true);
  });
});
