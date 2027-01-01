import { parseColorString } from '@camp-dev/shaders/color';
import { vec3 } from 'three/tsl';

export const fixedStops = (colors: readonly string[]) =>
  colors.map((color, index) => ({
    color: vec3(...parseColorString(color)),
    position: index / Math.max(colors.length - 1, 1),
  }));
