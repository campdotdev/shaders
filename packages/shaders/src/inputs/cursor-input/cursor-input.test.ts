import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CursorInput, type Vector2 } from './cursor-input.js';
import { readStroke } from './read-stroke.js';

function simulateMouseAt(x: number, y: number, size = 1000) {
  Object.defineProperty(window, 'innerWidth', {
    value: size,
    configurable: true,
  });
  Object.defineProperty(window, 'innerHeight', {
    value: size,
    configurable: true,
  });
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }));
}

// A 400 by 300 element at viewport (100, 200), so a pointer at (300, 350)
// is at its center and one at (600, 350) is past its right edge.
const fakeElement = {
  getBoundingClientRect: () => ({ left: 100, top: 200, width: 400, height: 300 }),
};

const firePointerMove = (clientX: number, clientY: number) => {
  window.dispatchEvent(new PointerEvent('pointermove', { clientX, clientY }));
};

describe('CursorInput', () => {
  beforeEach(() => {
    // happy-dom provides window/document; we just need a clean event slate.
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  describe('the shared raw target', () => {
    it('follows a window pointermove, normalized to the element rect', () => {
      const cursor = new CursorInput({ element: fakeElement });

      expect(cursor.getTarget()).toBeNull();

      firePointerMove(300, 350);

      expect(cursor.getTarget()).toEqual([0.5, 0.5]);
      cursor.dispose();
    });

    it('keeps following a pointer that runs past the element edge', () => {
      const cursor = new CursorInput({ element: fakeElement });

      firePointerMove(600, 350);

      expect(cursor.getTarget()).toEqual([1.25, 0.5]);
      cursor.dispose();
    });

    it('reports whether the pointer is inside the element rect, and nothing before the first move', () => {
      const cursor = new CursorInput({ element: fakeElement });

      expect(cursor.isInside()).toBe(false);

      firePointerMove(300, 350);
      expect(cursor.isInside()).toBe(true);

      firePointerMove(600, 350);
      expect(cursor.isInside()).toBe(false);

      // The edge itself counts as inside on the near side and outside past
      // the far side, matching a 0..1 canvas.
      firePointerMove(100, 200);
      expect(cursor.isInside()).toBe(true);
      firePointerMove(500, 500);
      expect(cursor.isInside()).toBe(false);
      cursor.dispose();
    });
  });

  it('starts at the configured initial position', () => {
    const cursor = new CursorInput({ initial: [0.25, 0.75] });

    expect(cursor.get()).toEqual([0.25, 0.75]);
    cursor.dispose();
  });

  it('updates target on mousemove (in normalized 0..1 coordinates)', () => {
    const cursor = new CursorInput({ smoothing: 0 }); // no smoothing — read raw target

    Object.defineProperty(window, 'innerWidth', {
      value: 1000,
      configurable: true,
    });
    Object.defineProperty(window, 'innerHeight', {
      value: 500,
      configurable: true,
    });

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 500, clientY: 250 }));
    cursor.tick(1); // advance one full second; with smoothing 0, value snaps to target instantly

    expect(cursor.get()).toEqual([0.5, 0.5]);
    cursor.dispose();
  });

  it('approaches the target gradually when smoothing > 0', () => {
    const cursor = new CursorInput({ smoothing: 0.5, initial: [0, 0] });

    Object.defineProperty(window, 'innerWidth', {
      value: 1000,
      configurable: true,
    });
    Object.defineProperty(window, 'innerHeight', {
      value: 1000,
      configurable: true,
    });

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 1000, clientY: 1000 }));

    cursor.tick(0.016); // 16ms tick
    const after1 = cursor.get();

    expect(after1[0]).toBeGreaterThan(0);
    expect(after1[0]).toBeLessThan(1);

    cursor.tick(0.016);
    const after2 = cursor.get();

    expect(after2[0]).toBeGreaterThan(after1[0]); // monotonically approaching target
    cursor.dispose();
  });

  it('notifies subscribers on change', () => {
    const cursor = new CursorInput({ smoothing: 0 });
    const sub = vi.fn();

    cursor.on('change', sub);
    simulateMouseAt(500, 500);
    cursor.tick(1);

    expect(sub).toHaveBeenCalled();
    expect(sub.mock.calls[0]?.[0]).toEqual([0.5, 0.5]);
    cursor.dispose();
  });

  it('removes listeners on dispose', () => {
    const cursor = new CursorInput({ smoothing: 0 });
    const sub = vi.fn();

    cursor.on('change', sub);
    cursor.dispose();
    simulateMouseAt(500, 500);
    cursor.tick(1);

    expect(sub).not.toHaveBeenCalled();
  });

  it('normalizes against an element rect when `element` is supplied', () => {
    // Cursor at viewport (300, 350) is at element-relative (200, 150), the
    // center of the 400 by 300 fake element, so element-normalized (0.5, 0.5).
    const cursor = new CursorInput({ smoothing: 0, element: fakeElement });

    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 300, clientY: 350 }));
    cursor.tick(1);

    expect(cursor.get()).toEqual([0.5, 0.5]);
    cursor.dispose();
  });

  it('reports from tick whether the position changed', () => {
    const cursor = new CursorInput({ smoothing: 0 });

    expect(cursor.tick(0.016)).toBe(false);

    simulateMouseAt(500, 500);
    expect(cursor.tick(0.016)).toBe(true);
    expect(cursor.tick(0.016)).toBe(false);
    cursor.dispose();
  });

  it('lands exactly on the target once the gap is under a device pixel, then settles', () => {
    // smoothing 0.5 closes half the remaining gap per 60fps frame, so a gap
    // of 1 canvas unit is 2^-14, under the settle threshold, on the 14th
    // tick. Exact float equality would take about 53 more.
    const cursor = new CursorInput({ smoothing: 0.5, initial: [0, 0] });

    simulateMouseAt(1000, 1000);

    let ticksUntilSettled = 0;

    while (cursor.tick(1 / 60) && ticksUntilSettled < 60) ticksUntilSettled += 1;

    expect(ticksUntilSettled).toBeLessThanOrEqual(15);
    expect(cursor.get()).toEqual([1, 1]);
    expect(cursor.tick(1 / 60)).toBe(false);
    cursor.dispose();
  });

  it('caps the first tick after a parked stretch, so the glide survives a wake', () => {
    // smoothing 0.5 over one 30fps frame closes 1 - 0.5^2 = 75% of the gap.
    // A five second delta, which is what the scheduler reports on the first
    // tick after the scene parks, would close all of it and snap.
    const cursor = new CursorInput({ smoothing: 0.5, initial: [0, 0] });

    simulateMouseAt(1000, 1000);
    cursor.tick(5, true);

    expect(cursor.get()[0]).toBeCloseTo(0.75, 6);
    expect(cursor.get()[1]).toBeCloseTo(0.75, 6);
    cursor.dispose();
  });

  it('uses the full delta for an ordinary slow frame', () => {
    const cursor = new CursorInput({ smoothing: 0.9, initial: [0, 0] });

    simulateMouseAt(1000, 1000);
    cursor.tick(0.8);

    const expected = 1 - Math.pow(0.9, 0.8 * 60);

    expect(cursor.get()[0]).toBeCloseTo(expected, 6);
    expect(cursor.get()[1]).toBeCloseTo(expected, 6);
    cursor.dispose();
  });

  it('tells every move subscriber about each pointer move, and none after dispose', () => {
    const firstSubscriber = vi.fn();
    const secondSubscriber = vi.fn();
    const cursor = new CursorInput();

    cursor.onMove(firstSubscriber);
    cursor.onMove(secondSubscriber);
    simulateMouseAt(100, 100);
    simulateMouseAt(200, 200);

    expect(firstSubscriber).toHaveBeenCalledTimes(2);
    expect(secondSubscriber).toHaveBeenCalledTimes(2);

    cursor.dispose();
    simulateMouseAt(300, 300);

    expect(firstSubscriber).toHaveBeenCalledTimes(2);
    expect(secondSubscriber).toHaveBeenCalledTimes(2);
  });

  it('stops telling a move subscriber once it unsubscribes, leaving the others', () => {
    const leaving = vi.fn();
    const staying = vi.fn();
    const cursor = new CursorInput();
    const unsubscribe = cursor.onMove(leaving);

    cursor.onMove(staying);
    simulateMouseAt(100, 100);
    unsubscribe();
    simulateMouseAt(200, 200);

    expect(leaving).toHaveBeenCalledTimes(1);
    expect(staying).toHaveBeenCalledTimes(2);
    cursor.dispose();
  });

  describe('press gestures', () => {
    function pointer(type: string, pointerType: string, clientX: number, timeStamp: number) {
      const event = new PointerEvent(type, {
        pointerType,
        pointerId: 1,
        isPrimary: true,
        clientX,
        clientY: 350,
      });

      Object.defineProperty(event, 'timeStamp', { value: timeStamp });
      window.dispatchEvent(event);
    }

    it('moves the charge with the pen but records just the initial press', () => {
      const cursor = new CursorInput({ element: fakeElement });
      const record = vi.fn();
      const gesture = vi.fn();

      cursor.listenForPresses(record, gesture);
      pointer('pointerdown', 'pen', 200, 0);
      pointer('pointermove', 'pen', 300, 300);
      pointer('pointerup', 'pen', 400, 600);

      expect(record).toHaveBeenCalledExactlyOnceWith({ x: 0.25, y: 0.5 });
      expect(gesture.mock.calls.flat()).toEqual([
        { type: 'start', point: { x: 0.25, y: 0.5 } },
        { type: 'move', point: { x: 0.5, y: 0.5 } },
        { type: 'release', point: { x: 0.75, y: 0.5 } },
      ]);
      cursor.dispose();
    });

    it('releases a stationary finger hold without recording a tap, and cancels a swipe', () => {
      const cursor = new CursorInput({ element: fakeElement });
      const record = vi.fn();
      const gesture = vi.fn();
      const point = { x: 0.25, y: 0.5 };

      cursor.listenForPresses(record, gesture);
      pointer('pointerdown', 'touch', 200, 0);
      pointer('pointerup', 'touch', 203, 800);
      pointer('pointerdown', 'touch', 200, 900);
      pointer('pointermove', 'touch', 230, 950);
      pointer('pointerup', 'touch', 200, 1000);

      expect(record).not.toHaveBeenCalled();
      expect(gesture.mock.calls.flat()).toEqual([
        { type: 'start', point },
        { type: 'release', point },
        { type: 'start', point },
        { type: 'cancel' },
      ]);
      cursor.dispose();
    });
  });

  describe('scroll push', () => {
    // A 300 by 300 canvas at (0, 100) whose rect the test moves, standing
    // in for the page scrolling it. A 30 pixel scroll is a tenth of it.
    const makeCanvas = () => {
      const canvas = document.createElement('canvas');
      let rect = { left: 0, top: 100, width: 300, height: 300 };

      canvas.getBoundingClientRect = () => ({ ...rect }) as DOMRect;
      document.body.append(canvas);

      return {
        canvas,
        scrollTo: (top: number) => {
          rect = { ...rect, top };
        },
      };
    };

    interface Finger {
      id: number;
      x: number;
      y: number;
    }

    // Fires a touch event on the canvas: `touches` is every finger still
    // down after it, `changed` the fingers it is about.
    const fireTouch = (
      target: EventTarget,
      type: 'touchstart' | 'touchmove' | 'touchend',
      touches: Finger[],
      changed: Finger[] = touches,
    ) => {
      const toTouch = ({ id, x, y }: Finger) =>
        new Touch({ identifier: id, target, clientX: x, clientY: y });

      target.dispatchEvent(
        new TouchEvent(type, {
          touches: touches.map(toTouch),
          changedTouches: changed.map(toTouch),
          bubbles: true,
        }),
      );
    };

    const near = (value: number) => expect.closeTo(value, 9);

    it('pushes at the finger once the page scrolls the canvas under it', () => {
      const { canvas, scrollTo } = makeCanvas();
      const cursor = new CursorInput({ element: canvas });

      cursor.setScrollPush(true);
      fireTouch(canvas, 'touchstart', [{ id: 1, x: 100, y: 200 }]);
      scrollTo(70);
      cursor.tick(1 / 60);

      expect(cursor.getPush()).toEqual({
        from: [near(1 / 3), near(1 / 3 + 0.1)],
        to: [near(1 / 3), near(1 / 3)],
        presence: 1,
      });
      cursor.dispose();
    });

    it('prefers mouse movement to a pending scroll push and uses the push when stationary', () => {
      const { canvas, scrollTo } = makeCanvas();
      const cursor = new CursorInput({ element: canvas });
      const finger = { id: 1, x: 100, y: 200 };

      cursor.setScrollPush(true);
      fireTouch(canvas, 'touchstart', [finger]);
      fireTouch(canvas, 'touchend', [], [finger]);
      scrollTo(40);
      cursor.tick(1 / 60);

      const push = cursor.getPush();
      const from: Vector2 = [0.25, 0.5];
      const to: Vector2 = [0.75, 0.5];

      expect(push).not.toBeNull();
      expect(readStroke(cursor, from, to)).toEqual({ from, to, presence: 1 });
      expect(readStroke(cursor, to, [0.75, 0.5])).toEqual(push);
      cursor.dispose();
    });

    it('stays off until a host turns it on', () => {
      const { canvas, scrollTo } = makeCanvas();
      const cursor = new CursorInput({ element: canvas });

      fireTouch(canvas, 'touchstart', [{ id: 1, x: 100, y: 200 }]);
      scrollTo(70);
      cursor.tick(1 / 60);

      expect(cursor.getPush()).toBeNull();
      expect(cursor.isPushing()).toBe(false);
      cursor.dispose();
    });

    it('leaves the cursor to the mouse, and touch to the push', () => {
      const { canvas } = makeCanvas();
      const cursor = new CursorInput({ element: canvas });

      cursor.setScrollPush(true);
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientX: 150, clientY: 250, pointerType: 'touch' }),
      );
      expect(cursor.getTarget()).toBeNull();
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientX: 150, clientY: 250, pointerType: 'mouse' }),
      );
      expect(cursor.getTarget()).toEqual([0.5, 0.5]);
      cursor.dispose();
    });

    it('reports pushing from the touch until a fling settles', () => {
      const { canvas, scrollTo } = makeCanvas();
      const cursor = new CursorInput({ element: canvas });
      const finger = { id: 1, x: 100, y: 200 };

      cursor.setScrollPush(true);
      fireTouch(canvas, 'touchstart', [finger]);
      expect(cursor.isPushing()).toBe(true);
      fireTouch(canvas, 'touchend', [], [finger]);
      scrollTo(40);
      cursor.tick(1 / 60);
      expect(cursor.isPushing()).toBe(true);
      expect(cursor.getPush()).not.toBeNull();
      for (let frame = 0; frame < 3; frame += 1) cursor.tick(1 / 60);
      expect(cursor.isPushing()).toBe(false);
      expect(cursor.getPush()).toBeNull();
      cursor.dispose();
    });

    it('stops pushing when a second finger lands off the canvas while the first holds still', () => {
      const { canvas, scrollTo } = makeCanvas();
      const outside = document.createElement('div');
      const cursor = new CursorInput({ element: canvas });
      const finger = { id: 1, x: 100, y: 200 };
      const second = { id: 2, x: 100, y: 450 };

      document.body.append(outside);
      cursor.setScrollPush(true);
      fireTouch(canvas, 'touchstart', [finger]);
      fireTouch(outside, 'touchstart', [finger, second], [second]);
      scrollTo(70);
      cursor.tick(1 / 60);

      expect(cursor.getPush()).toBeNull();
      expect(cursor.isPushing()).toBe(false);
      cursor.dispose();
      outside.remove();
    });

    it('ends a fling when the next finger lands off the canvas and scrolls the page', () => {
      const { canvas, scrollTo } = makeCanvas();
      const outside = document.createElement('div');
      const cursor = new CursorInput({ element: canvas });
      const finger = { id: 1, x: 100, y: 200 };
      const next = { id: 2, x: 100, y: 450 };

      document.body.append(outside);
      cursor.setScrollPush(true);
      fireTouch(canvas, 'touchstart', [finger]);
      fireTouch(canvas, 'touchend', [], [finger]);
      scrollTo(70);
      cursor.tick(1 / 60);
      expect(cursor.getPush()).not.toBeNull();
      fireTouch(outside, 'touchstart', [next]);
      scrollTo(40);
      cursor.tick(1 / 60);

      expect(cursor.getPush()).toBeNull();
      expect(cursor.isPushing()).toBe(false);
      cursor.dispose();
      outside.remove();
    });

    it('tells a push-start subscriber when a finger lands, so a parked host can wake', () => {
      const { canvas } = makeCanvas();
      const cursor = new CursorInput({ element: canvas });
      const onPushStart = vi.fn();

      cursor.setScrollPush(true);
      cursor.onPushStart(onPushStart);
      fireTouch(canvas, 'touchstart', [{ id: 1, x: 100, y: 200 }]);
      expect(onPushStart).toHaveBeenCalledTimes(1);
      cursor.dispose();
    });

    it('tells a push-end subscriber once, when the fling settles', () => {
      const { canvas, scrollTo } = makeCanvas();
      const cursor = new CursorInput({ element: canvas });
      const finger = { id: 1, x: 100, y: 200 };
      const onPushEnd = vi.fn();

      cursor.setScrollPush(true);
      cursor.onPushEnd(onPushEnd);
      fireTouch(canvas, 'touchstart', [finger]);
      fireTouch(canvas, 'touchend', [], [finger]);
      scrollTo(70);
      cursor.tick(1 / 60);
      expect(onPushEnd).not.toHaveBeenCalled();

      // The page stops, and the fling settles after its still frames.
      for (let frame = 0; frame < 5; frame += 1) cursor.tick(1 / 60);

      expect(cursor.isPushing()).toBe(false);
      expect(onPushEnd).toHaveBeenCalledTimes(1);
      cursor.dispose();
    });

    it('ends a pinch whose last finger lifts off the canvas', () => {
      const { canvas } = makeCanvas();
      const outside = document.createElement('div');
      const cursor = new CursorInput({ element: canvas });
      const onCanvas = { id: 1, x: 100, y: 200 };
      const offCanvas = { id: 2, x: 100, y: 450 };
      const onPushEnd = vi.fn();

      document.body.append(outside);
      cursor.setScrollPush(true);
      cursor.onPushEnd(onPushEnd);
      fireTouch(canvas, 'touchstart', [onCanvas]);
      fireTouch(outside, 'touchstart', [onCanvas, offCanvas], [offCanvas]);
      fireTouch(canvas, 'touchend', [offCanvas], [onCanvas]);
      expect(onPushEnd).not.toHaveBeenCalled();

      fireTouch(outside, 'touchend', [], [offCanvas]);

      expect(onPushEnd).toHaveBeenCalledTimes(1);
      cursor.dispose();
      outside.remove();
    });

    it('ends each contact once, however it ends, and never on dispose', () => {
      const { canvas, scrollTo } = makeCanvas();
      const cursor = new CursorInput({ element: canvas });
      const events: string[] = [];
      const first = { id: 1, x: 100, y: 200 };
      const second = { id: 2, x: 150, y: 250 };

      cursor.setScrollPush(true);
      cursor.onPushStart(() => events.push('start'));
      cursor.onPushEnd(() => events.push('end'));

      // A finger lands mid-fling: the fling's contact ends, then the new one starts.
      fireTouch(canvas, 'touchstart', [first]);
      fireTouch(canvas, 'touchend', [], [first]);
      scrollTo(70);
      cursor.tick(1 / 60);
      fireTouch(canvas, 'touchstart', [second]);
      expect(events).toEqual(['start', 'end', 'start']);

      // A second finger makes a pinch, which ends once every finger lifts.
      fireTouch(canvas, 'touchstart', [second, first], [first]);
      fireTouch(canvas, 'touchend', [first], [second]);
      expect(events).toEqual(['start', 'end', 'start']);
      fireTouch(canvas, 'touchend', [], [first]);
      expect(events).toEqual(['start', 'end', 'start', 'end']);

      // Scroll push turned off mid-push ends the contact.
      fireTouch(canvas, 'touchstart', [first]);
      cursor.setScrollPush(false);
      expect(events).toEqual(['start', 'end', 'start', 'end', 'start', 'end']);

      // Dispose tears the listeners down without telling them.
      cursor.setScrollPush(true);
      fireTouch(canvas, 'touchstart', [second]);
      cursor.dispose();
      expect(events).toEqual(['start', 'end', 'start', 'end', 'start', 'end', 'start']);
    });

    it('stops listening when turned off or disposed', () => {
      const { canvas, scrollTo } = makeCanvas();
      const cursor = new CursorInput({ element: canvas });
      const onPushStart = vi.fn();

      cursor.onPushStart(onPushStart);
      cursor.setScrollPush(true);
      cursor.setScrollPush(false);
      fireTouch(canvas, 'touchstart', [{ id: 1, x: 100, y: 200 }]);
      scrollTo(70);
      cursor.tick(1 / 60);
      expect(cursor.getPush()).toBeNull();

      cursor.setScrollPush(true);
      cursor.dispose();
      fireTouch(canvas, 'touchstart', [{ id: 2, x: 100, y: 200 }]);
      expect(onPushStart).not.toHaveBeenCalled();
    });
  });

  describe('scripted strokes', () => {
    // A point code moves, shaped like an animation signal such as Motion's
    // MotionValue.
    const createPoint = (initial: Vector2) => {
      let value = initial;
      const listeners = new Set<(next: Vector2) => void>();

      return {
        get: () => value,
        on: (_event: 'change', listener: (next: Vector2) => void) => {
          listeners.add(listener);

          return () => listeners.delete(listener);
        },
        set: (next: Vector2) => {
          value = next;
          for (const listener of listeners) listener(next);
        },
      };
    };

    it('strokes from where the point was attached to each point it moves to, once per tick', () => {
      const cursor = new CursorInput({ element: fakeElement });
      const point = createPoint([0.2, 0.8]);

      cursor.setStrokePoint(point);
      cursor.tick(1 / 60);
      expect(cursor.getScriptedStroke()).toBeNull();

      point.set([0.3, 0.7]);
      cursor.tick(1 / 60);
      expect(cursor.getScriptedStroke()).toEqual({ from: [0.2, 0.8], to: [0.3, 0.7], presence: 1 });

      point.set([0.5, 0.4]);
      cursor.tick(1 / 60);
      expect(cursor.getScriptedStroke()).toEqual({ from: [0.3, 0.7], to: [0.5, 0.4], presence: 1 });

      cursor.tick(1 / 60);
      expect(cursor.getScriptedStroke()).toBeNull();
      cursor.dispose();
    });

    // A scheduler's first tick after a start or a resume has a delta of 0.
    it('holds the travel through a tick with no delta, and strokes it on the next', () => {
      const cursor = new CursorInput({ element: fakeElement });
      const point = createPoint([0.2, 0.8]);

      cursor.setStrokePoint(point);
      point.set([0.3, 0.7]);
      cursor.tick(0);
      expect(cursor.getScriptedStroke()).toBeNull();

      cursor.tick(1 / 60);
      expect(cursor.getScriptedStroke()).toEqual({ from: [0.2, 0.8], to: [0.3, 0.7], presence: 1 });
      cursor.dispose();
    });

    it('ends the stroke on detach, and starts afresh from wherever the point is when re-attached', () => {
      const cursor = new CursorInput({ element: fakeElement });
      const point = createPoint([0.2, 0.8]);

      cursor.setStrokePoint(point);
      point.set([0.3, 0.7]);
      cursor.tick(1 / 60);
      cursor.setStrokePoint(null);
      point.set([0.9, 0.1]);
      cursor.tick(1 / 60);
      expect(cursor.getScriptedStroke()).toBeNull();

      cursor.setStrokePoint(point);
      cursor.tick(1 / 60);
      expect(cursor.getScriptedStroke()).toBeNull();

      point.set([0.8, 0.2]);
      cursor.tick(1 / 60);
      expect(cursor.getScriptedStroke()).toEqual({ from: [0.9, 0.1], to: [0.8, 0.2], presence: 1 });
      cursor.dispose();
    });

    // A script that holds still draws nothing, but readers still ignore the
    // mouse and the push while it is attached.
    it('reports a script as attached whether or not it moved this tick', () => {
      const cursor = new CursorInput({ element: fakeElement });
      const point = createPoint([0.2, 0.8]);

      expect(cursor.isScripting()).toBe(false);

      cursor.setStrokePoint(point);
      cursor.tick(1 / 60);
      expect(cursor.isScripting()).toBe(true);

      cursor.setStrokePoint(null);
      expect(cursor.isScripting()).toBe(false);
      cursor.dispose();
    });

    it('lets go of its point on dispose', () => {
      const cursor = new CursorInput({ element: fakeElement });
      const point = createPoint([0.2, 0.8]);

      cursor.setStrokePoint(point);
      point.set([0.3, 0.7]);
      cursor.tick(1 / 60);
      cursor.dispose();

      expect(cursor.isScripting()).toBe(false);
      expect(cursor.getScriptedStroke()).toBeNull();
    });
  });
});
