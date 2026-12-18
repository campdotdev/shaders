import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FrameScheduler } from '../frame-scheduler/frame-scheduler.js';
import { createIntersectionWatcher } from '../intersection/intersection.js';
import { createVisibilityWatcher } from '../visibility/visibility.js';

describe('runtime integration', () => {
  let rafCallbacks: FrameRequestCallback[] = [];
  let nextRafId = 0;
  let visibilityState = 'visible';
  const visibilityListeners: Array<() => void> = [];
  let observerCallback: IntersectionObserverCallback | null = null;

  beforeEach(() => {
    rafCallbacks = [];
    nextRafId = 0;
    visibilityState = 'visible';
    visibilityListeners.length = 0;
    observerCallback = null;

    vi.stubGlobal('requestAnimationFrame', (frameCallback: FrameRequestCallback) => {
      rafCallbacks.push(frameCallback);

      return ++nextRafId;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityState,
    });
    vi.spyOn(document, 'addEventListener').mockImplementation((type, listener) => {
      if (type === 'visibilitychange') visibilityListeners.push(listener as () => void);
    });
    vi.spyOn(document, 'removeEventListener').mockImplementation((type, listener) => {
      if (type === 'visibilitychange') {
        const listenerIndex = visibilityListeners.indexOf(listener as () => void);

        if (listenerIndex >= 0) visibilityListeners.splice(listenerIndex, 1);
      }
    });

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          observerCallback = callback;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const tickFrame = (now = performance.now()) => {
    const callbacks = rafCallbacks;

    rafCallbacks = [];
    for (const frameCallback of callbacks) frameCallback(now);
  };

  it('combined gates: scene only ticks when visible AND in-view AND not idle', () => {
    const scheduler = new FrameScheduler();
    const client = vi.fn();

    scheduler.add(client);
    scheduler.start();

    const visibility = createVisibilityWatcher();
    const canvas = document.createElement('canvas');
    const intersection = createIntersectionWatcher(canvas);

    const update = () => {
      const should = visibility.isVisible() && intersection.isInView();

      if (should) scheduler.resume();
      else scheduler.pause();
    };

    visibility.subscribe(update);
    intersection.subscribe(update);
    update();

    tickFrame(0);
    expect(client).toHaveBeenCalledTimes(1);

    visibilityState = 'hidden';
    visibilityListeners.forEach((visibilityListener) => visibilityListener());
    tickFrame(16);
    expect(client).toHaveBeenCalledTimes(1);

    visibilityState = 'visible';
    visibilityListeners.forEach((visibilityListener) => visibilityListener());
    tickFrame(32);
    expect(client).toHaveBeenCalledTimes(2);

    observerCallback!([{ isIntersecting: false } as IntersectionObserverEntry], null as never);
    tickFrame(48);
    expect(client).toHaveBeenCalledTimes(2);

    observerCallback!([{ isIntersecting: true } as IntersectionObserverEntry], null as never);
    tickFrame(64);
    expect(client).toHaveBeenCalledTimes(3);

    scheduler.setIdle(true);
    tickFrame(80);
    expect(client).toHaveBeenCalledTimes(4);
    tickFrame(96);
    expect(client).toHaveBeenCalledTimes(4);

    scheduler.requestRender();
    tickFrame(112);
    expect(client).toHaveBeenCalledTimes(5);
  });

  it('frame cap: limits a visible scene, and leaves the pause gates alone', () => {
    const scheduler = new FrameScheduler();
    const client = vi.fn();

    scheduler.setMaxFPS(30);
    scheduler.add(client);
    scheduler.start();

    const canvas = document.createElement('canvas');
    const intersection = createIntersectionWatcher(canvas);

    intersection.subscribe(() => {
      if (intersection.isInView()) scheduler.resume();
      else scheduler.pause();
    });

    tickFrame(1000);
    tickFrame(1016.7);
    tickFrame(1033.3);
    expect(client).toHaveBeenCalledTimes(2);

    observerCallback!([{ isIntersecting: false } as IntersectionObserverEntry], null as never);
    scheduler.setMaxFPS(60);
    tickFrame(1050);
    tickFrame(1066.7);
    expect(client).toHaveBeenCalledTimes(2);

    observerCallback!([{ isIntersecting: true } as IntersectionObserverEntry], null as never);
    tickFrame(5000);
    tickFrame(5016.7);
    expect(client).toHaveBeenCalledTimes(4);
  });
});
