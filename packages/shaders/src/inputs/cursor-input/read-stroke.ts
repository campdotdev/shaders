import type { PushStroke } from '../scroll-push/scroll-push.js';
import type { CursorInput, Vector2 } from './cursor-input.js';

export function readStroke(
  input: CursorInput,
  from: Vector2 | null,
  to: Vector2 | null,
): PushStroke | null {
  if (input.isScripting()) return input.getScriptedStroke();
  if (from && to && (from[0] !== to[0] || from[1] !== to[1])) {
    return { from, to, presence: 1 };
  }

  return input.getPush();
}
