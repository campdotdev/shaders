import type { PushStroke } from '../../engine.js';

const GROW_SPEED = 1.5;
const GROW_RISE = 0.08;
const GROW_SETTLE = 0.25;
const GROW_REST = 0.001;

export interface Growth {
  step: (stroke: PushStroke | null, delta: number, aspect: number, disabled: boolean) => number;
  reset: () => void;
  readonly share: number;
}

function strokeSpeed({ from, to }: PushStroke, delta: number, aspect: number): number {
  return Math.hypot((to[0] - from[0]) * aspect, to[1] - from[1]) / delta;
}

export function createGrowth(): Growth {
  let share = 0;

  return {
    step(stroke, delta, aspect, disabled) {
      if (delta <= 0) return share;
      const speed = stroke && stroke.presence > 0 ? strokeSpeed(stroke, delta, aspect) : 0;
      const target = disabled ? 0 : 1 - Math.exp(-speed / GROW_SPEED);
      const ease = target > share ? GROW_RISE : GROW_SETTLE;

      share += (target - share) * (1 - Math.exp(-delta / ease));
      if (share < GROW_REST) share = 0;

      return share;
    },
    reset() {
      share = 0;
    },
    get share() {
      return share;
    },
  };
}
