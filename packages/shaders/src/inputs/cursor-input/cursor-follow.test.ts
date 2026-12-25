import { describe, expect, it, vi } from 'vitest';

import { createCursorFollow } from './cursor-follow.js';
import type { Vector2 } from './cursor-input.js';

const ONE_FRAME = 1 / 60;

const makeScheduler = (idle: boolean) => ({ idle, requestRender: vi.fn(() => true) });

const lerpAfter = (seconds: number, smoothing: number, from = 0) =>
  1 - (1 - from) * Math.pow(smoothing, seconds * 60);

describe('createCursorFollow', () => {
  describe('smoothing', () => {
    it('holds the initial position and zero presence until told to follow', () => {
      const follow = createCursorFollow({ initial: [0.5, 2], smoothing: 0 });

      follow.tick(ONE_FRAME);

      expect(follow.position.get()).toEqual([0.5, 2]);
      expect(follow.presence.get()).toBe(0);
    });

    it('caps the first tick after idle at 1/30 second and gives later ticks their full delta', () => {
      const scheduler = makeScheduler(true);
      const follow = createCursorFollow({ initial: [0, 0], smoothing: 0.9, scheduler });

      follow.moveTo([1, 1], true);
      follow.tick(5);

      const afterWake = lerpAfter(1 / 30, 0.9);

      expect(follow.position.get()[0]).toBeCloseTo(afterWake, 10);
      expect(follow.presence.get()).toBeCloseTo(lerpAfter(1 / 30, 0.63), 10);

      follow.moveTo([1, 1], true);
      follow.tick(0.2);

      expect(follow.position.get()[0]).toBeCloseTo(lerpAfter(0.2, 0.9, afterWake), 10);
    });

    it('caps again once the follow has settled and the scheduler has gone idle', () => {
      const scheduler = makeScheduler(true);
      const follow = createCursorFollow({ initial: [0, 0], smoothing: 0.9, scheduler });

      follow.moveTo([1, 1], true);
      follow.tick(ONE_FRAME);
      follow.tick(5);
      follow.tick(ONE_FRAME);
      expect(follow.position.get()).toEqual([1, 1]);

      follow.moveTo([2, 2], true);
      follow.tick(5);

      expect(follow.position.get()[0]).toBeCloseTo(1 + lerpAfter(1 / 30, 0.9), 10);
    });

    it.each([
      ['the scheduler is already drawing', makeScheduler(false)],
      ['there is no scheduler', undefined],
    ])('uses the full first delta when %s', (_case, scheduler) => {
      const follow = createCursorFollow({ initial: [0, 0], smoothing: 0.9, scheduler });

      follow.moveTo([1, 1], true);
      follow.tick(0.2);

      expect(follow.position.get()[0]).toBeCloseTo(lerpAfter(0.2, 0.9), 10);
    });
  });

  describe('render requests', () => {
    it('requests a render on a move, before any tick', () => {
      const scheduler = makeScheduler(true);
      const follow = createCursorFollow({ initial: [0, 0], smoothing: 0, scheduler });

      follow.tick(ONE_FRAME);
      expect(scheduler.requestRender).not.toHaveBeenCalled();

      follow.moveTo([1, 1], true);

      expect(scheduler.requestRender).toHaveBeenCalledTimes(1);
    });

    it('keeps the request alive through zero-length ticks until a positive tick', () => {
      const scheduler = makeScheduler(true);
      const follow = createCursorFollow({ initial: [0.5, 0.5], smoothing: 0.5, scheduler });

      follow.moveTo([0.5, 0.5], false);
      scheduler.requestRender.mockClear();

      follow.tick(0);
      expect(scheduler.requestRender).toHaveBeenCalledTimes(1);
      follow.tick(0);
      expect(scheduler.requestRender).toHaveBeenCalledTimes(2);

      follow.tick(ONE_FRAME);
      expect(scheduler.requestRender).toHaveBeenCalledTimes(2);
    });

    it('requests renders while either channel moves, then stops', () => {
      const scheduler = makeScheduler(true);
      const follow = createCursorFollow({ initial: [0, 0], smoothing: 0, scheduler });

      follow.moveTo([1, 1], true);
      follow.tick(ONE_FRAME);
      scheduler.requestRender.mockClear();

      follow.tick(ONE_FRAME);
      expect(follow.position.get()).toEqual([1, 1]);
      expect(scheduler.requestRender).toHaveBeenCalledTimes(1);

      for (let frame = 0; frame < 60; frame += 1) follow.tick(ONE_FRAME);
      expect(follow.presence.get()).toBe(1);
      scheduler.requestRender.mockClear();

      follow.tick(ONE_FRAME);
      expect(scheduler.requestRender).not.toHaveBeenCalled();
    });
  });

  describe('listeners', () => {
    const listen = (initial: Vector2) => {
      const follow = createCursorFollow({ initial, smoothing: 0 });
      const onPosition = vi.fn();
      const onPresence = vi.fn();
      const stopPosition = follow.position.on('change', onPosition);

      follow.presence.on('change', onPresence);

      return { follow, onPosition, onPresence, stopPosition };
    };

    it('notifies only position when presence holds', () => {
      const { follow, onPosition, onPresence } = listen([0.5, 0.5]);

      follow.moveTo([2, 2], false);
      follow.tick(ONE_FRAME);

      expect(onPosition.mock.calls).toEqual([[[2, 2]]]);
      expect(onPresence).not.toHaveBeenCalled();
    });

    it('notifies only presence when position holds', () => {
      const { follow, onPosition, onPresence } = listen([0.5, 0.5]);

      follow.moveTo([0.5, 0.5], true);
      follow.tick(ONE_FRAME);

      expect(onPosition).not.toHaveBeenCalled();
      expect(onPresence.mock.calls).toEqual([[follow.presence.get()]]);
      expect(follow.presence.get()).toBeCloseTo(0.37, 10);
    });

    it('notifies nobody once both channels have settled', () => {
      const { follow, onPosition, onPresence } = listen([0, 0]);

      follow.moveTo([1, 1], true);
      for (let frame = 0; frame < 60; frame += 1) follow.tick(ONE_FRAME);
      onPosition.mockClear();
      onPresence.mockClear();

      follow.moveTo([1, 1], true);
      follow.tick(ONE_FRAME);

      expect(onPosition).not.toHaveBeenCalled();
      expect(onPresence).not.toHaveBeenCalled();
    });

    it('advances both channels before it notifies either', () => {
      const { follow } = listen([0, 0]);
      const presenceSeen: number[] = [];

      follow.position.on('change', () => presenceSeen.push(follow.presence.get()));
      follow.moveTo([1, 1], true);
      follow.tick(ONE_FRAME);

      expect(presenceSeen).toEqual([follow.presence.get()]);
      expect(presenceSeen[0]).toBeGreaterThan(0);
    });

    it('drops a listener on unsubscribe and every listener on dispose', () => {
      const { follow, onPosition, onPresence, stopPosition } = listen([0, 0]);

      stopPosition();
      follow.moveTo([1, 1], true);
      follow.tick(ONE_FRAME);
      expect(onPosition).not.toHaveBeenCalled();
      expect(onPresence).toHaveBeenCalledTimes(1);

      follow.dispose();
      follow.tick(ONE_FRAME);
      expect(onPresence).toHaveBeenCalledTimes(1);
    });
  });
});
