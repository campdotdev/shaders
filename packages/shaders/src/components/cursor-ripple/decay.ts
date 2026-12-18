import { dampingForLifetime } from '../../engine.js';

const LONGEST_LIFETIME_SECONDS = 5;

const SHORTEST_LIFETIME_SECONDS = 0.05;

export function lifetimeForDecay(decay: number): number {
  const clamped = Math.min(1, Math.max(0, decay));
  const ratio = SHORTEST_LIFETIME_SECONDS / LONGEST_LIFETIME_SECONDS;

  return LONGEST_LIFETIME_SECONDS * ratio ** clamped;
}

export function dampingForDecay(decay: number): number {
  return dampingForLifetime(lifetimeForDecay(decay));
}
