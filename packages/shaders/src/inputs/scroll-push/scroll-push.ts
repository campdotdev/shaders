export const FLING_SETTLE_FRAMES = 3;

export const RESTING_WOBBLE_PX = 4;

export interface TouchPoint {
  id: number;
  x: number;
  y: number;
}

export interface TouchSnapshot {
  touches: readonly TouchPoint[];
  changed: readonly TouchPoint[];
}

export interface CanvasRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PushStroke {
  from: readonly [number, number];
  to: readonly [number, number];
  presence: number;
}

export type PushPhase = 'idle' | 'down' | 'fling' | 'pinch';

export interface PushTracker {
  getPhase: () => PushPhase;
  touchStart: (snapshot: TouchSnapshot, rect: CanvasRect) => void;
  touchMove: (snapshot: TouchSnapshot, rect: CanvasRect) => void;
  touchStartAnywhere: (snapshot: TouchSnapshot) => void;
  touchEnd: (snapshot: TouchSnapshot) => void;
  touchEndAnywhere: (snapshot: TouchSnapshot) => void;
  frame: (rect: CanvasRect) => PushStroke | undefined;
  cancel: () => void;
}

interface Point {
  x: number;
  y: number;
}

const toCanvas = (touch: TouchPoint, rect: CanvasRect): Point => ({
  x: touch.x - rect.left,
  y: touch.y - rect.top,
});

function toStroke(brush: Point, push: Point, rect: CanvasRect): PushStroke {
  const to = [brush.x / rect.width, brush.y / rect.height] as const;
  const from = [to[0] - push.x / rect.width, to[1] - push.y / rect.height] as const;
  const onCanvas = to[0] >= 0 && to[0] < 1 && to[1] >= 0 && to[1] < 1;

  return { from, to, presence: onCanvas ? 1 : 0 };
}

export function createPushTracker(
  onContactStart?: () => void,
  onContactEnd?: () => void,
): PushTracker {
  let phase: PushPhase = 'idle';
  let inContact = false;
  let fingerId: number | null = null;
  let brush: Point | null = null;
  let previousBrush: Point | null = null;
  let previousRect: CanvasRect | null = null;
  let stillFrames = 0;
  let restingAt: TouchPoint | null = null;

  const reset = () => {
    phase = 'idle';
    fingerId = null;
    brush = null;
    previousBrush = null;
    previousRect = null;
    restingAt = null;
    if (!inContact) return;
    inContact = false;
    onContactEnd?.();
  };

  const startPinch = () => {
    fingerId = null;
    brush = null;
    phase = 'pinch';
  };

  const isMoving = (touch: TouchPoint): boolean => {
    if (restingAt && Math.hypot(touch.x - restingAt.x, touch.y - restingAt.y) <= RESTING_WOBBLE_PX)
      return false;
    restingAt = null;

    return true;
  };

  const endPinchOnLastLift = (snapshot: TouchSnapshot) => {
    if (phase === 'pinch' && snapshot.touches.length === 0) reset();
  };

  const findTracked = (points: readonly TouchPoint[]) =>
    points.find((point) => point.id === fingerId);

  const flingSettled = (canvasMoved: boolean): boolean => {
    stillFrames = canvasMoved ? 0 : stillFrames + 1;
    if (stillFrames < FLING_SETTLE_FRAMES) return false;
    reset();

    return true;
  };

  return {
    getPhase: () => phase,

    touchStart(snapshot, rect) {
      if (snapshot.touches.length > 1) {
        startPinch();

        return;
      }
      const [touch] = snapshot.changed;

      if (!touch) return;
      reset();
      fingerId = touch.id;
      restingAt = touch;
      brush = toCanvas(touch, rect);
      previousBrush = brush;
      previousRect = rect;
      stillFrames = 0;
      phase = 'down';
      inContact = true;
      onContactStart?.();
    },

    touchMove(snapshot, rect) {
      if (phase === 'down' && snapshot.touches.length > 1) startPinch();
      const touch = phase === 'down' ? findTracked(snapshot.changed) : undefined;

      if (touch && isMoving(touch)) brush = toCanvas(touch, rect);
    },

    touchStartAnywhere(snapshot) {
      if (phase === 'fling') reset();
      if (phase === 'down' && snapshot.touches.length > 1) startPinch();
    },

    touchEnd(snapshot) {
      endPinchOnLastLift(snapshot);
      if (phase !== 'down' || !findTracked(snapshot.changed)) return;
      if (snapshot.touches.length > 0) {
        startPinch();

        return;
      }
      stillFrames = 0;
      phase = 'fling';
    },

    touchEndAnywhere: endPinchOnLastLift,

    frame(rect) {
      if (!brush || !previousBrush || !previousRect) return undefined;

      const canvas = { x: rect.left - previousRect.left, y: rect.top - previousRect.top };
      const push = {
        x: canvas.x + brush.x - previousBrush.x,
        y: canvas.y + brush.y - previousBrush.y,
      };
      const pushingBrush = brush;

      previousRect = rect;
      previousBrush = brush;
      if (phase === 'fling' && flingSettled(canvas.x !== 0 || canvas.y !== 0)) return undefined;
      if (push.x === 0 && push.y === 0) return undefined;

      return toStroke(pushingBrush, push, rect);
    },

    cancel: reset,
  };
}
