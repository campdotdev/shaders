export const INTRO_SECONDS = 1.5;

export const INTRO_STAGGER = 0.3;

export interface OnCanvasInputs {
  aspect: number;
  angle: number;
  reach: number;
}

export function onCanvasHalfStretch({ aspect, angle, reach }: OnCanvasInputs): number {
  const radians = (angle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));

  const cornerSide = 0.5 * cos - (aspect / 2) * sin;

  if (cornerSide > reach) return (aspect / 2 + reach * sin) / cos;

  if (cornerSide < -reach) return (0.5 + reach * cos) / sin;

  return (aspect / 2) * cos + 0.5 * sin;
}
