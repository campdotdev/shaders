import { vec3 } from 'three/tsl';

import { type ColorRampStop, parseColorString } from '../../engine.js';

export const parseColor = (color: string): [number, number, number] => parseColorString(color);

export interface ColorStop {
  color: string;
  position?: number;
}

export type Palette = [string, string, string, string];

export const colorStopsKey = (stops: ColorStop[]): string =>
  stops.map((stop) => `${stop.color}@${stop.position ?? ''}`).join('|');

export const toColorRampStops = (stops: ColorStop[]): ColorRampStop[] => {
  const lastIndex = Math.max(stops.length - 1, 1);

  return stops.map((stop, index) => {
    const [redChannel, greenChannel, blueChannel] = parseColor(stop.color);
    const position =
      typeof stop.position === 'number'
        ? Math.min(Math.max(stop.position, 0), 1)
        : index / lastIndex;

    return {
      color: vec3(redChannel, greenChannel, blueChannel),
      position,
    };
  });
};
