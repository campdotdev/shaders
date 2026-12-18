import { headingOnJ, MOCK_HEIGHT, MOCK_WIDTH, pointOnJ } from './reactive-smudge';

const ENTRY_MARGIN = 90;

export interface ArrowPose {
  x: number;
  y: number;
  angle: number;
}

const BOX = [71.595, 87.924] as const;

const TIP = [8.6, 8.09] as const;

const NOTCH = [35.38, 62.16] as const;

const UNTURNED_HEADING = (Math.atan2(TIP[1] - NOTCH[1], TIP[0] - NOTCH[0]) * 180) / Math.PI;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

function rotate(x: number, y: number, angle: number): [number, number] {
  const turn = toRadians(angle);

  return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
}

export const STILL_FRAME_ARROW: ArrowPose = { x: 208.44, y: 65.7, angle: 76.89 };

export function angleForHeading(heading: number): number {
  return heading - UNTURNED_HEADING;
}

export function headingForAngle(angle: number): number {
  return angle + UNTURNED_HEADING;
}

export const STILL_FRAME_HEADING = headingForAngle(STILL_FRAME_ARROW.angle);

function fromCenter([pointX, pointY]: readonly [number, number], angle: number): [number, number] {
  return rotate(pointX - BOX[0] / 2, pointY - BOX[1] / 2, angle);
}

function arrowWithPointAt(
  local: readonly [number, number],
  [atX, atY]: readonly [number, number],
  angle: number,
): ArrowPose {
  const [offsetX, offsetY] = fromCenter(local, angle);

  return { x: atX - BOX[0] / 2 - offsetX, y: atY - BOX[1] / 2 - offsetY, angle };
}

export function arrowAtPointer(pointer: readonly [number, number], angle: number): ArrowPose {
  return arrowWithPointAt(TIP, pointer, angle);
}

export function arrowTip({ x, y, angle }: ArrowPose): [number, number] {
  const [tipX, tipY] = fromCenter(TIP, angle);

  return [x + BOX[0] / 2 + tipX, y + BOX[1] / 2 + tipY];
}

export function headingToward(current: number, dx: number, dy: number): number {
  return current + shortestTurn(current, (Math.atan2(dy, dx) * 180) / Math.PI);
}

export function entryPoint([x, y]: readonly [number, number]): [number, number] {
  const alongX = Math.min(Math.max(x, 0), MOCK_WIDTH);
  const alongY = Math.min(Math.max(y, 0), MOCK_HEIGHT);
  const edges = [
    { inside: x, point: [-ENTRY_MARGIN, alongY] },
    { inside: MOCK_WIDTH - x, point: [MOCK_WIDTH + ENTRY_MARGIN, alongY] },
    { inside: y, point: [alongX, -ENTRY_MARGIN] },
    { inside: MOCK_HEIGHT - y, point: [alongX, MOCK_HEIGHT + ENTRY_MARGIN] },
  ] as const;
  const nearest = edges.reduce((best, edge) => (edge.inside < best.inside ? edge : best));

  return [nearest.point[0], nearest.point[1]];
}

export function exitDistance([x, y]: readonly [number, number], heading: number): number {
  const turn = toRadians(heading);
  const across = (from: number, step: number, size: number) => {
    if (step > STRAIGHT) return (size + ENTRY_MARGIN - from) / step;
    if (step < -STRAIGHT) return (-ENTRY_MARGIN - from) / step;

    return Infinity;
  };

  return Math.max(
    0,
    Math.min(across(x, Math.cos(turn), MOCK_WIDTH), across(y, Math.sin(turn), MOCK_HEIGHT)),
  );
}

const STRAIGHT = 1e-9;

export function pointAlong(
  [x, y]: readonly [number, number],
  heading: number,
  distance: number,
): [number, number] {
  const turn = toRadians(heading);

  return [x + Math.cos(turn) * distance, y + Math.sin(turn) * distance];
}

export const STILL_FRAME_TIP = arrowTip(STILL_FRAME_ARROW);

export function shortestTurn(from: number, to: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

const J_END: readonly [number, number] = [
  pointOnJ(1)[0] * MOCK_WIDTH,
  pointOnJ(1)[1] * MOCK_HEIGHT,
];

const TRAIL = (() => {
  const { x, y, angle } = STILL_FRAME_ARROW;
  const [offsetX, offsetY] = rotate(
    J_END[0] - (x + BOX[0] / 2),
    J_END[1] - (y + BOX[1] / 2),
    -angle,
  );

  return [BOX[0] / 2 + offsetX, BOX[1] / 2 + offsetY] as const;
})();

export function swoopPose(t: number): ArrowPose {
  const [x, y] = pointOnJ(t);
  const pathHeading = headingOnJ(t);
  const settle = Math.min(Math.max((t - 0.55) / 0.45, 0), 1);
  const blend = settle * settle * (3 - 2 * settle);
  const heading = pathHeading + shortestTurn(pathHeading, STILL_FRAME_HEADING) * blend;

  return arrowWithPointAt(TRAIL, [x * MOCK_WIDTH, y * MOCK_HEIGHT], angleForHeading(heading));
}
