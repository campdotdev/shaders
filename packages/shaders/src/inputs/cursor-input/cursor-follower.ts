import { createSignal } from '../create-signal.js';
import { POSITION_SETTLE_THRESHOLD, type Vector2 } from './cursor-input.js';
import { Smoother } from './smoother.js';

const PRESENCE_SMOOTHING = 0.63;

const PRESENCE_SETTLE_THRESHOLD = 1e-3;

export interface CursorFollowerHost {
  readonly idle: boolean;
  requestRender(): void;
}

export interface CursorFollowerOptions {
  initial: Vector2;
  smoothing: number;
  host?: CursorFollowerHost;
}

export interface CursorFollowerSignal<T> {
  get(): T;
  on(event: 'change', listener: (value: T) => void): () => void;
}

export interface CursorFollower {
  position: CursorFollowerSignal<Vector2>;
  presence: CursorFollowerSignal<number>;
  follow(pointer: Vector2, inside: boolean): void;
  tick(delta: number): void;
  dispose(): void;
}

export function createCursorFollower({
  initial,
  smoothing,
  host,
}: CursorFollowerOptions): CursorFollower {
  const position = new Smoother(initial, {
    smoothing,
    settleThreshold: POSITION_SETTLE_THRESHOLD,
  });
  const presence = new Smoother([0], {
    smoothing: PRESENCE_SMOOTHING,
    settleThreshold: PRESENCE_SETTLE_THRESHOLD,
  });
  const readPosition = (): Vector2 => {
    const [x, y] = position.get();

    return [x ?? 0, y ?? 0];
  };
  const readPresence = () => presence.get()[0] ?? 0;
  const positionChannel = createSignal<Vector2>(readPosition);
  const presenceChannel = createSignal<number>(readPresence);

  let wakeTickPending = false;
  let burstActive = false;
  let untickedTarget = false;

  const follow = (pointer: Vector2, inside: boolean) => {
    position.setTarget(pointer);
    presence.setTarget([inside ? 1 : 0]);
    if (!burstActive && host?.idle === true) wakeTickPending = true;
    host?.requestRender();
    burstActive = true;
    untickedTarget = true;
  };

  const tick = (delta: number) => {
    const afterIdle = wakeTickPending;

    wakeTickPending = false;
    if (delta > 0) untickedTarget = false;
    const positionMoved = position.tick(delta, afterIdle);
    const presenceMoved = presence.tick(delta, afterIdle);

    if (positionMoved) {
      const snapshot = readPosition();

      for (const listener of positionChannel.listeners) listener(snapshot);
    }
    if (presenceMoved) {
      const snapshot = readPresence();

      for (const listener of presenceChannel.listeners) listener(snapshot);
    }
    burstActive = positionMoved || presenceMoved || untickedTarget;
    if (burstActive) host?.requestRender();
  };

  const dispose = () => {
    positionChannel.listeners.clear();
    presenceChannel.listeners.clear();
  };

  return {
    position: positionChannel.signal,
    presence: presenceChannel.signal,
    follow,
    tick,
    dispose,
  };
}
