import { describe, expect, it } from 'vitest';

import type { AnimatableSignal } from '../../react/hooks/animatable-signal/animatable-signal.js';
import { isLedWallStatic } from './static.js';

const numberSignal: AnimatableSignal<number> = { get: () => 0.5, on: () => () => undefined };
const pointSignal: AnimatableSignal<readonly [number, number]> = {
  get: () => [0.5, 0.5] as const,
  on: () => () => undefined,
};

const still = { flicker: 0, swellCenter: [0.5, 0.5] as const, speed: 2.4, swell: 0.85 };

describe('isLedWallStatic', () => {
  it('is static when the flicker depth is 0, whatever the swell', () => {
    expect(isLedWallStatic(still)).toBe(true);
    expect(isLedWallStatic({ ...still, swell: 0 })).toBe(true);
  });

  it('is static when the speed is 0, whatever the flicker depth', () => {
    expect(isLedWallStatic({ ...still, flicker: 0.5, speed: 0 })).toBe(true);
  });

  it('is live when the dots breathe: flicker and speed both nonzero', () => {
    expect(isLedWallStatic({ ...still, flicker: 0.3 })).toBe(false);
  });

  it('treats the swell center as static whether it is a tuple, a signal, or the cursor', () => {
    expect(isLedWallStatic({ ...still, swellCenter: [0.2, 0.8] as const })).toBe(true);
    expect(isLedWallStatic({ ...still, swellCenter: pointSignal })).toBe(true);
    expect(isLedWallStatic({ ...still, swellCenter: 'cursor' })).toBe(true);
  });

  it('is live when the swell is a signal', () => {
    expect(isLedWallStatic({ ...still, swell: numberSignal })).toBe(false);
  });

  it('is live when flicker or speed is a signal, even one currently at 0', () => {
    const zeroSignal: AnimatableSignal<number> = { get: () => 0, on: () => () => undefined };

    expect(isLedWallStatic({ ...still, flicker: zeroSignal })).toBe(false);
    expect(isLedWallStatic({ ...still, speed: zeroSignal })).toBe(false);
  });
});
