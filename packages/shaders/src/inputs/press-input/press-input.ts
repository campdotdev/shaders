// A press is an event, so two presses at one point must both reach every
// reader. Only the scene holds history. A controller can send to several
// scenes without carrying old presses into a newly mounted one.
export interface PressPoint {
  /** Fraction of the canvas width from the left edge. */
  readonly x: number;
  /** Fraction of the canvas height from the top edge. */
  readonly y: number;
}

// A reader that draws a hold needs the whole gesture. Keep this internal
// so usePress still reports a mouse down or a confirmed tap exactly once.
export type PressGesture =
  | { type: 'start' | 'move' | 'release' | 'scripted'; point: PressPoint }
  | { type: 'cancel' };

export type GestureListener = (gesture: PressGesture) => void;

export interface Press extends PressPoint {
  /** Seconds since the press. */
  readonly age: number;
}

export interface PressSignal {
  /** Up to 32 presses from the last three seconds, oldest first. */
  get(): readonly Press[];
  /** Subscribe to new presses only. Returns the unsubscribe function. */
  on(event: 'press', listener: (press: Press) => void): () => void;
}

export interface PressController {
  /** Send a press at a point on the canvas. Defaults to the center. */
  press(point?: PressPoint): void;
  /** Connect a scene to future scripted presses. */
  on(event: 'press', listener: (point: PressPoint) => void): () => void;
}

// ---- Send scripted presses

export function createPressController(): PressController {
  const listeners = new Set<(point: PressPoint) => void>();

  return {
    press(point = { x: 0.5, y: 0.5 }) {
      for (const listener of listeners) listener(point);
    },
    on(_event, listener) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// ---- Track a scene's recent presses

// Keep a short history for frame readers. The cap bounds storage even
// when an app sends a burst of scripted presses between frames.
const HISTORY_MS = 3000;
const MAX_PRESSES = 32;

export class PressInput implements PressSignal {
  private readonly listeners = new Set<(press: Press) => void>();
  private readonly gestures = new Set<GestureListener>();
  private readonly history: Array<PressPoint & { time: number }> = [];
  private controller: PressController | null = null;
  private stopController: (() => void) | undefined;
  private readers = 0;
  private paused = false;
  private pointerPresses = true;
  private stopPointer: (() => void) | undefined;

  constructor(
    private readonly wake: () => void,
    private readonly listen: (
      record: (point: PressPoint) => void,
      gesture: GestureListener,
    ) => () => void,
  ) {}

  setPointerPresses(enabled: boolean) {
    this.pointerPresses = enabled;
    this.sync();
  }

  // The first reader starts tracking. The last one takes its history with
  // it, so a later mount never inherits presses from a previous component.
  readonly retain = () => {
    this.readers += 1;
    if (this.readers === 1) this.sync();

    return () => {
      this.readers -= 1;
      if (this.readers === 0) this.sync();
    };
  };

  readonly setPaused = (paused: boolean) => {
    this.paused = paused;
    this.sync();
  };

  onGesture(listener: GestureListener) {
    this.gestures.add(listener);

    return () => {
      this.gestures.delete(listener);
    };
  }

  private readonly gesture = (event: PressGesture) => {
    for (const listener of this.gestures) listener(event);
  };

  private readonly scripted = (point: PressPoint) => {
    this.record(point);
    this.gesture({ type: 'scripted', point });
  };

  private readonly record = ({ x, y }: PressPoint) => {
    const press = { x, y, age: 0 };

    if (this.history.length === MAX_PRESSES) this.history.shift();
    this.history.push({ x, y, time: performance.now() });
    this.wake();
    for (const listener of this.listeners) listener(press);
  };

  get() {
    const now = performance.now();
    const recent: Press[] = [];

    for (const { x, y, time } of this.history) {
      if (now - time < HISTORY_MS) recent.push({ x, y, age: (now - time) / 1000 });
    }

    return recent;
  }

  on(_event: 'press', listener: (press: Press) => void) {
    // Two components may pass the same callback. Each subscription owns
    // its cleanup, even when their callbacks have the same identity.
    const notify = (press: Press) => listener(press);

    this.listeners.add(notify);

    return () => {
      this.listeners.delete(notify);
    };
  }

  setController(controller: PressController | null) {
    this.stopController?.();
    this.stopController = undefined;
    this.controller = controller;
    this.sync();
  }

  private sync() {
    const active = this.readers > 0 && !this.paused;

    if (active && this.pointerPresses) {
      this.stopPointer ??= this.listen(this.record, this.gesture);
    } else {
      this.stopPointer?.();
      this.stopPointer = undefined;
    }
    if (!active) {
      this.stopController?.();
      this.history.length = 0;
      this.stopController = undefined;

      return;
    }
    this.stopController ??= this.controller?.on('press', this.scripted);
  }
}
