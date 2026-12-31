export interface Tuning<T = number, Width = T> {
  level: T;
  width: Width;
  frequency: T;
  strength: T;
}

export const initialTuning: Tuning = { level: 0.25, width: 0.009, frequency: 16, strength: 0.28 };
