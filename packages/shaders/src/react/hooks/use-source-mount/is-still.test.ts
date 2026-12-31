import { describe, expect, it } from 'vitest';

import type { AnimatableSignal } from '../animatable-signal/animatable-signal.js';
import { isStill } from './is-still.js';

const signalAtZero: AnimatableSignal<number> = { get: () => 0, on: () => () => undefined };

describe('isStill', () => {
  it('is still when every speed is a literal 0', () => {
    expect(isStill([0])).toBe(true);
    expect(isStill([0, 0])).toBe(true);
  });

  it('moves when any speed is not 0', () => {
    expect(isStill([0, 0.5])).toBe(false);
    expect(isStill([-1])).toBe(false);
  });

  it('counts a signal as moving even while it reads 0', () => {
    expect(isStill([signalAtZero])).toBe(false);
    expect(isStill([0, signalAtZero])).toBe(false);
  });

  it("moves for 'always'", () => {
    expect(isStill('always')).toBe(false);
  });
});
