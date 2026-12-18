import type { SvgMarkup } from '../../primitives/mark-atlas/plan.js';

export type { SvgMarkup } from '../../primitives/mark-atlas/plan.js';

export type DotShape =
  | 'circle'
  | 'cross'
  | {
      svg: SvgMarkup;
    };

export interface MarkEntries {
  entries: readonly DotShape[];
  key: string;
}

export function resolveMarkEntries(shape: DotShape | readonly DotShape[]): MarkEntries {
  const entries = isDotShape(shape) ? [shape] : [...shape];

  return { entries, key: JSON.stringify(entries) };
}

function isDotShape(shape: DotShape | readonly DotShape[]): shape is DotShape {
  return typeof shape === 'string' || !Array.isArray(shape);
}
