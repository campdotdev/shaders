import type { Vector2 } from '../../engine.js';
import { toRibbonSpace } from './pulses.js';

export interface SweepGuards {
  follow: number;
  keep: number;
  nextSlotAge: number;
  farthest: number;
}

export interface SweepStroke {
  from: Vector2;
  to: Vector2;
}

export type SweepStep =
  | { kind: 'start'; from: Vector2; to: Vector2 }
  | { kind: 'extend'; to: Vector2 };

export interface HoverSweep {
  step: (stroke: SweepStroke | null, now: number, guards: SweepGuards) => SweepStep | null;
  letGo: () => void;
}

export function strokePoint(
  point: Vector2,
  aspect: number,
  angleDegrees: number,
): [number, number] {
  return toRibbonSpace((point[0] - 0.5) * aspect, 0.5 - point[1], angleDegrees);
}

const HOLD_SECONDS = 0.1;

function missesRibbon({ from, to }: SweepStroke, farthest: number): boolean {
  return Math.min(from[1], to[1]) > farthest || Math.max(from[1], to[1]) < -farthest;
}

export function createHoverSweep(): HoverSweep {
  let following = false;
  let startedAt = 0;
  let end: Vector2 = [0, 0];
  let movedAt = Number.NEGATIVE_INFINITY;

  return {
    step(stroke, now, { follow, keep, nextSlotAge, farthest }) {
      if (!stroke) {
        if (following && now - movedAt < HOLD_SECONDS) return null;

        following = false;

        return null;
      }

      if (missesRibbon(stroke, farthest)) {
        following = false;

        return null;
      }

      movedAt = now;

      const slotFree = nextSlotAge >= keep;

      if (following) {
        if (!slotFree || now - startedAt < follow) {
          end = stroke.to;

          return { kind: 'extend', to: end };
        }

        const from = end;

        startedAt = now;
        end = stroke.to;

        return { kind: 'start', from, to: end };
      }

      if (!slotFree) return null;

      const { from } = stroke;

      following = true;
      startedAt = now;
      end = stroke.to;

      return { kind: 'start', from, to: end };
    },
    letGo() {
      following = false;
    },
  };
}
