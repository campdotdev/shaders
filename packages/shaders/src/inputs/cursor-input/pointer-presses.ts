// A mouse or pen can press immediately. A finger might be starting a
// scroll or pinch, so remember where it landed until it lifts. Track moves
// in capture only during a possible tap, even over controls that eat moves.
import type { PressPoint } from '../press-input/press-input.js';
import type { Vector2 } from './cursor-input.js';

// Allow a little finger drift in CSS pixels and reject long holds.
const TAP_SLOP_PX = 10;
const TAP_LIMIT_MS = 300;

interface Contact {
  id: number;
  clientX: number;
  clientY: number;
  start: number;
  point: PressPoint;
}

// The near edges count and the far edges belong to the next canvas.
export function insideCanvas([x, y]: Vector2) {
  return x >= 0 && x < 1 && y >= 0 && y < 1;
}

// ---- Distinguish a tap from a drag or pinch

export function trackPresses(
  target: EventTarget,
  pointAt: (event: PointerEvent) => Vector2,
  record: (point: PressPoint) => void,
) {
  let contact: Contact | null = null;

  const cancel = () => {
    contact = null;
    target.removeEventListener('pointermove', move, true);
  };

  const down = (event: Event) => {
    if (!(event instanceof PointerEvent)) return;
    // A second finger anywhere cancels the first, even outside the scene.
    const touch = event.pointerType === 'touch';

    if (touch && (contact || !event.isPrimary)) {
      cancel();

      return;
    }
    const point = pointAt(event);

    if (!insideCanvas(point)) return;
    const [x, y] = point;

    if (touch) {
      contact = {
        id: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        start: event.timeStamp,
        point: { x, y },
      };
      target.addEventListener('pointermove', move, true);
    } else {
      record({ x, y });
    }
  };

  const withinSlop = (start: Contact, event: PointerEvent) =>
    Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) <= TAP_SLOP_PX;

  const move = (event: Event) => {
    if (!contact || !(event instanceof PointerEvent) || contact.id !== event.pointerId) return;
    if (!withinSlop(contact, event)) cancel();
  };

  const up = (event: Event) => {
    if (!contact || !(event instanceof PointerEvent) || contact.id !== event.pointerId) return;
    const tap = contact;

    cancel();
    if (
      withinSlop(tap, event) &&
      event.timeStamp - tap.start <= TAP_LIMIT_MS &&
      insideCanvas(pointAt(event))
    ) {
      record(tap.point);
    }
  };

  // ---- Attach listeners while the scene has readers

  // Capture sees controls over the canvas and scrolls in nested containers.
  // Never prevent the browser's scrolling, zooming or button activation.
  target.addEventListener('pointerdown', down, true);
  target.addEventListener('pointerup', up, true);
  target.addEventListener('pointercancel', cancel, true);
  target.addEventListener('scroll', cancel, true);

  return () => {
    cancel();
    target.removeEventListener('pointerdown', down, true);
    target.removeEventListener('pointerup', up, true);
    target.removeEventListener('pointercancel', cancel, true);
    target.removeEventListener('scroll', cancel, true);
  };
}
