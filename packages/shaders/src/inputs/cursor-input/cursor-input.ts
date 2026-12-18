import type { GestureListener, PressPoint } from '../press-input/press-input.js';
import {
  type CanvasRect,
  createPushTracker,
  type PushStroke,
  type PushTracker,
  type TouchPoint,
} from '../scroll-push/scroll-push.js';
import { insideCanvas, trackPresses } from './pointer-presses.js';
import { Smoother } from './smoother.js';

export type Vector2 = readonly [number, number];

export interface CursorInputOptions {
  smoothing?: number;
  initial?: Vector2;
  target?: EventTarget;
  element?: {
    getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  };
}

export const POSITION_SETTLE_THRESHOLD = 1e-4;

export interface StrokePoint {
  get(): Vector2;
  on(event: 'change', listener: (value: Vector2) => void): () => void;
}

interface TouchListLike {
  readonly length: number;
  [index: number]: { identifier: number; clientX: number; clientY: number };
}

interface TouchEventLike extends Event {
  touches: TouchListLike;
  changedTouches: TouchListLike;
}

const isTouchEvent = (event: Event): event is TouchEventLike => 'touches' in event;

const isEventTarget = (value: unknown): value is EventTarget =>
  typeof value === 'object' &&
  value !== null &&
  'addEventListener' in value &&
  typeof value.addEventListener === 'function';

const toPoints = (list: TouchListLike): TouchPoint[] =>
  Array.from({ length: list.length }, (_, index) => {
    const touch = list[index];

    return { id: touch?.identifier ?? -1, x: touch?.clientX ?? 0, y: touch?.clientY ?? 0 };
  });

const toSnapshot = (event: TouchEventLike) => ({
  touches: toPoints(event.touches),
  changed: toPoints(event.changedTouches),
});

const PASSIVE = { passive: true } as const;

const copy = ([x, y]: Vector2): Vector2 => [x, y];

export class CursorInput {
  private stopPresses: (() => void) | undefined;
  private readonly position: Smoother;
  private target: Vector2 | null = null;
  private targetDirty = false;
  private inside = false;
  private readonly listeners = new Set<(value: Vector2) => void>();
  private readonly moveListeners = new Set<() => void>();
  private readonly eventTarget: EventTarget;
  private readonly element: CursorInputOptions['element'];
  private readonly handlePointerMove: (e: Event) => void;
  private disposed = false;
  private pushTracker: PushTracker | null = null;
  private framePush: PushStroke | null = null;
  private readonly pushStartListeners = new Set<() => void>();
  private readonly pushEndListeners = new Set<() => void>();
  private strokePoint: StrokePoint | null = null;
  private strokeFrom: Vector2 | null = null;
  private frameScriptedStroke: PushStroke | null = null;
  private readonly handleTouchStart = (event: Event) => {
    if (isTouchEvent(event)) this.pushTracker?.touchStart(toSnapshot(event), this.readRect());
  };
  private readonly handleTouchMove = (event: Event) => {
    if (isTouchEvent(event)) this.pushTracker?.touchMove(toSnapshot(event), this.readRect());
  };
  private readonly handleTouchEnd = (event: Event) => {
    if (isTouchEvent(event)) this.pushTracker?.touchEnd(toSnapshot(event));
  };
  private readonly handleAnyTouchStart = (event: Event) => {
    if (isTouchEvent(event)) this.pushTracker?.touchStartAnywhere(toSnapshot(event));
  };
  private readonly handleAnyTouchEnd = (event: Event) => {
    if (isTouchEvent(event)) this.pushTracker?.touchEndAnywhere(toSnapshot(event));
  };

  constructor(opts: CursorInputOptions = {}) {
    const { smoothing = 0.1, initial = [0.5, 0.5], target, element } = opts;

    this.position = new Smoother(initial, {
      smoothing,
      settleThreshold: POSITION_SETTLE_THRESHOLD,
    });
    this.eventTarget = target ?? (typeof window !== 'undefined' ? window : new EventTarget());
    this.element = element;

    this.handlePointerMove = (e: Event) => {
      if (!(e instanceof MouseEvent)) return;
      const pointerEvent = e;

      if (this.isPushedTouch(pointerEvent)) return;

      this.target = this.pointAt(pointerEvent);
      this.inside = insideCanvas(this.target);
      this.position.setTarget(this.target);
      this.targetDirty = true;
      for (const moveListener of this.moveListeners) moveListener();
    };

    this.eventTarget.addEventListener('pointermove', this.handlePointerMove);
  }

  private pointAt(event: MouseEvent): Vector2 {
    const rect = this.element?.getBoundingClientRect() ?? {
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    };

    return [
      (event.clientX - rect.left) / (rect.width || 1),
      (event.clientY - rect.top) / (rect.height || 1),
    ];
  }

  listenForPresses(record: (point: PressPoint) => void, gesture?: GestureListener) {
    this.stopPresses?.();
    const stop = trackPresses(this.eventTarget, (event) => this.pointAt(event), record, gesture);

    this.stopPresses = stop;

    return () => {
      stop();
      if (this.stopPresses === stop) this.stopPresses = undefined;
    };
  }

  get(): Vector2 {
    const [x, y] = this.position.get();

    return [x ?? 0, y ?? 0];
  }

  getTarget(): Vector2 | null {
    return this.target;
  }

  isInside(): boolean {
    return this.inside;
  }

  setScrollPush(enabled: boolean): void {
    const element = this.element;

    if (this.disposed || enabled === (this.pushTracker !== null)) return;
    if (!isEventTarget(element)) return;
    if (!enabled) {
      element.removeEventListener('touchstart', this.handleTouchStart);
      element.removeEventListener('touchmove', this.handleTouchMove);
      element.removeEventListener('touchend', this.handleTouchEnd);
      element.removeEventListener('touchcancel', this.handleTouchEnd);
      this.eventTarget.removeEventListener('touchstart', this.handleAnyTouchStart);
      this.eventTarget.removeEventListener('touchend', this.handleAnyTouchEnd);
      this.eventTarget.removeEventListener('touchcancel', this.handleAnyTouchEnd);
      this.pushTracker?.cancel();
      this.pushTracker = null;
      this.framePush = null;

      return;
    }
    this.pushTracker = createPushTracker(
      () => {
        for (const listener of this.pushStartListeners) listener();
      },
      () => {
        for (const listener of this.pushEndListeners) listener();
      },
    );
    element.addEventListener('touchstart', this.handleTouchStart, PASSIVE);
    element.addEventListener('touchmove', this.handleTouchMove, PASSIVE);
    element.addEventListener('touchend', this.handleTouchEnd, PASSIVE);
    element.addEventListener('touchcancel', this.handleTouchEnd, PASSIVE);
    this.eventTarget.addEventListener('touchstart', this.handleAnyTouchStart, PASSIVE);
    this.eventTarget.addEventListener('touchend', this.handleAnyTouchEnd, PASSIVE);
    this.eventTarget.addEventListener('touchcancel', this.handleAnyTouchEnd, PASSIVE);
  }

  setStrokePoint(point: StrokePoint | null): void {
    if (this.disposed) return;
    this.strokePoint = point;
    this.strokeFrom = point ? copy(point.get()) : null;
    this.frameScriptedStroke = null;
  }

  getScriptedStroke(): PushStroke | null {
    return this.frameScriptedStroke;
  }

  isScripting(): boolean {
    return this.strokePoint !== null;
  }

  getPush(): PushStroke | null {
    return this.framePush;
  }

  isPushing(): boolean {
    const phase = this.pushTracker?.getPhase();

    return phase === 'down' || phase === 'fling';
  }

  onPushStart(listener: () => void): () => void {
    this.pushStartListeners.add(listener);

    return () => {
      this.pushStartListeners.delete(listener);
    };
  }

  onPushEnd(listener: () => void): () => void {
    this.pushEndListeners.add(listener);

    return () => {
      this.pushEndListeners.delete(listener);
    };
  }

  on(_eventType: 'change', changeListener: (value: Vector2) => void): () => void {
    this.listeners.add(changeListener);

    return () => this.listeners.delete(changeListener);
  }

  onMove(moveListener: () => void): () => void {
    this.moveListeners.add(moveListener);

    return () => {
      this.moveListeners.delete(moveListener);
    };
  }

  tick(delta: number, afterIdle = false): boolean {
    if (this.disposed) return false;
    this.framePush = this.pushTracker?.frame(this.readRect()) ?? null;
    this.frameScriptedStroke = delta > 0 ? this.readScriptedStroke() : null;
    const moved = this.position.tick(delta, afterIdle);

    if (!moved && !this.targetDirty) return false;

    this.targetDirty = false;
    const snapshot = this.get();

    for (const listener of this.listeners) listener(snapshot);

    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.pushEndListeners.clear();
    this.setScrollPush(false);
    this.pushStartListeners.clear();
    this.stopPresses?.();
    this.disposed = true;
    this.strokePoint = null;
    this.strokeFrom = null;
    this.frameScriptedStroke = null;
    this.eventTarget.removeEventListener('pointermove', this.handlePointerMove);
    this.listeners.clear();
    this.moveListeners.clear();
  }

  private readScriptedStroke(): PushStroke | null {
    const from = this.strokeFrom;

    if (!this.strokePoint || !from) return null;
    const to = copy(this.strokePoint.get());

    if (to[0] === from[0] && to[1] === from[1]) return null;
    this.strokeFrom = to;

    return { from, to, presence: 1 };
  }

  private isPushedTouch(event: MouseEvent): boolean {
    return this.pushTracker !== null && 'pointerType' in event && event.pointerType === 'touch';
  }

  private readRect(): CanvasRect {
    const rect = this.element?.getBoundingClientRect() ?? { left: 0, top: 0, width: 1, height: 1 };

    return { left: rect.left, top: rect.top, width: rect.width || 1, height: rect.height || 1 };
  }
}
