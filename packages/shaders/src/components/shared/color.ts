import { parseColorString } from '../../engine.js';

export const parseColor = (color: string): [number, number, number] => parseColorString(color);

export interface ColorStop {
  color: string;
  position?: number;
}

export type Palette = [string, string, string, string];

export const stopPositions = (stops: ColorStop[]): number[] => {
  const lastIndex = Math.max(stops.length - 1, 1);

  return stops.map(({ position }, index) =>
    typeof position === 'number' ? Math.min(Math.max(position, 0), 1) : index / lastIndex,
  );
};
