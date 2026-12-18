export interface PressPoint {
  readonly x: number;
  readonly y: number;
}

export type PressGesture =
  | { type: 'start' | 'move' | 'release' | 'scripted'; point: PressPoint }
  | { type: 'cancel' };

export type GestureListener = (gesture: PressGesture) => void;

export interface Press extends PressPoint {
  readonly age: number;
}

export interface PressSignal {
  get(): readonly Press[];
  on(event: 'press', listener: (press: Press) => void): () => void;
}

export interface PressController {
  press(point?: PressPoint): void;
  on(event: 'press', listener: (point: PressPoint) => void): () => void;
}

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
