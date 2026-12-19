import { describe, expect, it, vi } from 'vitest';

import { createCursorFollower } from './cursor-follower.js';

const makeHost = (idle: boolean) => ({ idle, requestRender: vi.fn() });

const FRAME = 1 / 60;

describe('createCursorFollower', () => {
  it('caps the first tick after idle at one 30fps frame and gives later ticks their full delta', () => {
    const follower = createCursorFollower({
      initial: [0.5, 0.5],
      smoothing: 0.9,
      host: makeHost(true),
    });

    follower.follow([1, 1], true);
    follower.tick(5);

    expect(follower.position.get()[0]).toBeCloseTo(0.595, 6);

    follower.tick(0.8);

    const expected = 1 - (1 - 0.595) * Math.pow(0.9, 0.8 * 60);

    expect(follower.position.get()[0]).toBeCloseTo(expected, 6);
    expect(follower.position.get()[0]).toBeGreaterThan(0.99);
  });

  it('keeps asking for a frame across zero-length ticks after a move until a positive tick lands', () => {
    const host = makeHost(true);
    const follower = createCursorFollower({ initial: [0, 0], smoothing: 0.5, host });

    follower.follow([0.5, 0.5], false);
    expect(host.requestRender).toHaveBeenCalledTimes(1);

    follower.tick(0);
    expect(follower.position.get()).toEqual([0, 0]);
    expect(host.requestRender).toHaveBeenCalledTimes(2);

    follower.tick(0);
    expect(follower.position.get()).toEqual([0, 0]);
    expect(host.requestRender).toHaveBeenCalledTimes(3);

    follower.tick(FRAME);
    expect(follower.position.get()[0]).toBeCloseTo(0.25, 6);
    expect(host.requestRender).toHaveBeenCalledTimes(4);

    let framesDrawn = 0;

    while (host.requestRender.mock.calls.length === 4 + framesDrawn && framesDrawn < 60) {
      follower.tick(FRAME);
      framesDrawn += 1;
    }

    expect(follower.position.get()).toEqual([0.5, 0.5]);
    expect(framesDrawn).toBeLessThan(60);
    expect(host.requestRender).toHaveBeenCalledTimes(4 + framesDrawn - 1);
  });

  it('notifies each channel only when its own value changes', () => {
    const follower = createCursorFollower({ initial: [0, 0], smoothing: 0 });
    const positionChanges: Array<readonly [number, number]> = [];
    const presenceChanges: number[] = [];

    follower.position.on('change', (value) => positionChanges.push(value));
    follower.presence.on('change', (value) => presenceChanges.push(value));

    follower.follow([0.5, 0.5], false);
    follower.tick(FRAME);

    expect(positionChanges).toEqual([[0.5, 0.5]]);
    expect(presenceChanges).toEqual([]);

    follower.tick(FRAME);

    expect(positionChanges).toHaveLength(1);
    expect(presenceChanges).toEqual([]);

    follower.follow([0.5, 0.5], true);
    follower.tick(FRAME);

    expect(positionChanges).toHaveLength(1);
    expect(presenceChanges).toHaveLength(1);
    expect(presenceChanges[0]).toBeGreaterThan(0);
    expect(presenceChanges[0]).toBeLessThan(1);
  });
});
