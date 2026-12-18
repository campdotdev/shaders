export const MOCK_WIDTH = 312;
export const MOCK_HEIGHT = 309;

interface ReactiveSmudge {
  strength: number;
  radius: number;
  laySeconds: number;
}

export const REACTIVE_SMUDGE: ReactiveSmudge = {
  strength: 0.25,
  radius: 0.24,
  laySeconds: 0.85,
};

const J_PATH = [
  [0.12, 1.15],
  [0.15, 0.55],
  [0.45, 0.35],
  [240 / MOCK_WIDTH, 101 / MOCK_HEIGHT],
] as const;

export function pointOnJ(t: number): [number, number] {
  const [p0, p1, p2, p3] = J_PATH;
  const u = 1 - t;
  const weights = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;

  return [
    weights[0] * p0[0] + weights[1] * p1[0] + weights[2] * p2[0] + weights[3] * p3[0],
    weights[0] * p0[1] + weights[1] * p1[1] + weights[2] * p2[1] + weights[3] * p3[1],
  ];
}

export function headingOnJ(t: number): number {
  const [p0, p1, p2, p3] = J_PATH;
  const u = 1 - t;
  const weights = [3 * u * u, 6 * u * t, 3 * t * t] as const;
  const dx =
    weights[0] * (p1[0] - p0[0]) + weights[1] * (p2[0] - p1[0]) + weights[2] * (p3[0] - p2[0]);
  const dy =
    weights[0] * (p1[1] - p0[1]) + weights[1] * (p2[1] - p1[1]) + weights[2] * (p3[1] - p2[1]);

  return (Math.atan2(dy * MOCK_HEIGHT, dx * MOCK_WIDTH) * 180) / Math.PI;
}
