import type { Vector2, WaveFieldStroke } from '../../engine.js';

const MAX_STROKE_TRAVEL = 0.25;

export function deriveStroke(
  previous: Vector2 | null,
  current: Vector2,
  presence: number,
): WaveFieldStroke | undefined {
  if (previous === null || presence <= 0) return undefined;
  if (previous[0] === current[0] && previous[1] === current[1]) return undefined;

  const travel = Math.max(Math.abs(current[0] - previous[0]), Math.abs(current[1] - previous[1]));

  if (travel > MAX_STROKE_TRAVEL) return undefined;

  return { from: previous, to: current, presence };
}
