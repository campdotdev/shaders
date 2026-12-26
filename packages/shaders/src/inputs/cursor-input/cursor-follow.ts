import type { FrameScheduler } from '../../runtime/frame-scheduler/frame-scheduler.js';
import { POSITION_SETTLE_THRESHOLD, type Vector2 } from './cursor-input.js';
import { Smoother } from './smoother.js';

const PRESENCE_SMOOTHING = 0.63;

const PRESENCE_SETTLE_THRESHOLD = 1e-3;

const createChannel = <T>(smoother: Smoother, get: () => T) => {
  const listeners = new Set<(value: T) => void>();

  return {
    signal: {
      get,
      on: (_event: 'change', listener: (value: T) => void) => {
        listeners.add(listener);

        return () => {
          listeners.delete(listener);
        };
      },
    },
    advance: (delta: number, afterIdle: boolean) => smoother.tick(delta, afterIdle),
    notify: () => {
      const value = get();

      for (const listener of listeners) listener(value);
    },
    clear: () => listeners.clear(),
  };
};

export function createCursorFollow({
  initial,
  smoothing,
  scheduler,
}: {
  initial: Vector2;
  smoothing: number;
  scheduler?: Pick<FrameScheduler, 'idle' | 'requestRender'>;
}) {
  const positionSmoother = new Smoother(initial, {
    smoothing,
    settleThreshold: POSITION_SETTLE_THRESHOLD,
  });
  const presenceSmoother = new Smoother([0], {
    smoothing: PRESENCE_SMOOTHING,
    settleThreshold: PRESENCE_SETTLE_THRESHOLD,
  });
  const position = createChannel(positionSmoother, (): Vector2 => {
    const [x, y] = positionSmoother.get();

    return [x ?? 0, y ?? 0];
  });
  const presence = createChannel(presenceSmoother, () => presenceSmoother.get()[0] ?? 0);

  let wakeTickPending = false;
  let burstActive = false;
  let untickedTarget = false;

  return {
    position: position.signal,
    presence: presence.signal,

    moveTo(target: Vector2, inside: boolean): void {
      positionSmoother.setTarget(target);
      presenceSmoother.setTarget([inside ? 1 : 0]);
      if (!burstActive && scheduler?.idle === true) wakeTickPending = true;
      scheduler?.requestRender();
      burstActive = true;
      untickedTarget = true;
    },

    tick(delta: number): void {
      const afterIdle = wakeTickPending;

      wakeTickPending = false;
      if (delta > 0) untickedTarget = false;
      const positionMoved = position.advance(delta, afterIdle);
      const presenceMoved = presence.advance(delta, afterIdle);

      if (positionMoved) position.notify();
      if (presenceMoved) presence.notify();
      burstActive = positionMoved || presenceMoved || untickedTarget;
      if (burstActive) scheduler?.requestRender();
    },

    dispose(): void {
      position.clear();
      presence.clear();
    },
  };
}
