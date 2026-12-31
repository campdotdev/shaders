import type {
  RidgeColor,
  RidgeField,
  RidgeSize,
} from '../../../../../../packages/shaders/src/primitives/pattern/inputs';
import { lighting } from '../illuminated-fabric/patterns';

export type { RidgeColor, RidgeField, RidgeSize };

export function ridgePattern(options: RidgeField['options']) {
  const field: RidgeField = { kind: 'ridges', options };

  return {
    ...field,
    ...lighting(field),
    palette(colors: RidgeColor['colors']): RidgeColor {
      return { ridges: field, colors };
    },
    remap(min: number, max: number): RidgeSize {
      return { ridges: field, min, max };
    },
  };
}
