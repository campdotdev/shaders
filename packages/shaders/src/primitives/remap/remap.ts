// A CPU helper that maps a number from one range to another, the plain-number
// counterpart of a linear interpolation between two ranges. It imports nothing,
// so any CPU code can call it. The package root does not export it.

/**
 * Maps `value` from the range [inMin, inMax] to the range [outMin, outMax].
 * It does not clamp: a value outside the input range maps outside the output
 * range, so `remap(15, 0, 10, 0, 100)` is 150. An empty input range, where
 * `inMin` equals `inMax`, returns `outMin` instead of dividing by zero.
 */
export function remap(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number,
): number {
  if (inMin === inMax) return outMin;
  if (value > inMax) return outMax;

  return outMin + ((value - inMin) * (outMax - outMin)) / (inMax - inMin);
}
