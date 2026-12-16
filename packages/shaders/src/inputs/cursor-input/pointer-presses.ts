// Press readers get mouse and pen downs or confirmed finger taps. A
// Ribbon also needs the intervening moves, lift and cancellation to draw
// a charge. Listen in capture while held, even over controls that eat moves.
import type { GestureListener, PressPoint } from '../press-input/press-input.js';
import type { Vector2 } from './cursor-input.js';

// Allow a little finger drift in CSS pixels. Only a short hold is a tap.
const TAP_SLOP_PX = 10;
const TAP_LIMIT_MS = 300;

interface Contact {
  id: number;
  touch: boolean;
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
  gesture?: GestureListener,
) {
  let contact: Contact | null = null;

  const detach = () => {
    contact = null;
    target.removeEventListener('pointermove', move, true);
  };

  const cancel = () => {
    if (!contact) return;
    detach();
    gesture?.({ type: 'cancel' });
  };

  const down = (event: Event) => {
    if (!(event instanceof PointerEvent)) return;
    // A second finger anywhere cancels the first, even outside the scene.
    const touch = event.pointerType === 'touch';

    if (touch && (contact?.touch === true || !event.isPrimary)) {
      cancel();

      return;
    }
    const point = pointAt(event);

    if (!insideCanvas(point)) return;
    const [x, y] = point;

    cancel();
    contact = {
      id: event.pointerId,
      touch,
      clientX: event.clientX,
      clientY: event.clientY,
      start: event.timeStamp,
      point: { x, y },
    };
    target.addEventListener('pointermove', move, true);
    gesture?.({ type: 'start', point: contact.point });
    if (!touch) record({ x, y });
  };

  const withinSlop = (start: Contact, event: PointerEvent) =>
    Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) <= TAP_SLOP_PX;

  const matches = (event: Event, held: Contact): event is PointerEvent =>
    event instanceof PointerEvent && held.id === event.pointerId;

  const move = (event: Event) => {
    if (!contact || !matches(event, contact)) return;
    if (contact.touch) {
      if (!withinSlop(contact, event)) cancel();

      return;
    }
    const [x, y] = pointAt(event);

    if (!insideCanvas([x, y])) {
      cancel();

      return;
    }
    gesture?.({ type: 'move', point: { x, y } });
  };

  const canRelease = (held: Contact, event: PointerEvent, point: Vector2) =>
    insideCanvas(point) && (!held.touch || withinSlop(held, event));

  const up = (event: Event) => {
    if (!contact || !matches(event, contact)) return;
    const held = contact;
    const [x, y] = pointAt(event);

    if (!canRelease(held, event, [x, y])) {
      cancel();

      return;
    }
    detach();
    // Stationary holds can release a charge. Only a quick lift counts
    // as a tap for the public Press signal.
    gesture?.({ type: 'release', point: held.touch ? held.point : { x, y } });
    if (held.touch && event.timeStamp - held.start <= TAP_LIMIT_MS) record(held.point);
  };

  // ---- Attach listeners while the scene has readers

  // Capture sees controls over the canvas and scrolls in nested containers.
  // Never prevent the browser's scrolling, zooming or button activation.
  target.addEventListener('pointerdown', down, true);
  target.addEventListener('pointerup', up, true);
  target.addEventListener('pointercancel', cancel, true);
  target.addEventListener('scroll', cancel, true);
  target.addEventListener('blur', cancel);

  return () => {
    cancel();
    target.removeEventListener('pointerdown', down, true);
    target.removeEventListener('pointerup', up, true);
    target.removeEventListener('pointercancel', cancel, true);
    target.removeEventListener('scroll', cancel, true);
    target.removeEventListener('blur', cancel);
  };
}
