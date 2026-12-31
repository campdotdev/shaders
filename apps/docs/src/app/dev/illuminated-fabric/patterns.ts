import { palette } from '@/lib/palette';

import type { RidgeField } from '../ridges/pattern';

export const foldDefaults = { density: 3.6, bias: 0.48, weave: 0.17, billow: 1 };
export const glowDefaults = {
  colors: [palette.orange[11], palette.red[9], palette.magenta[2]] as const,
  intensity: 0.88,
  sheen: 0.8,
};

interface FoldOptions {
  density?: number;
  bias?: number;
  weave?: number;
  billow?: number;
  speed?: number;
}

interface DepthGlowOptions {
  colors?: readonly [string, string] | readonly [string, string, string];
  intensity?: number;
  sheen?: number;
}

export function depthGlow(options: DepthGlowOptions = {}) {
  return { kind: 'depthGlow', options } as const;
}

export interface FoldField {
  kind: 'folds';
  options: FoldOptions;
}

export interface FoldColor {
  folds: FoldField;
  colors: readonly [string, string, ...string[]];
}

export interface FoldSize {
  folds: FoldField;
  min: number;
  max: number;
}

type DepthPattern = RidgeField | FoldField;

export interface Illuminated {
  pattern: DepthPattern;
  light: ReturnType<typeof depthGlow>;
}

export function lighting(pattern: DepthPattern) {
  return {
    illuminate(light: Illuminated['light']): Illuminated {
      return { pattern, light };
    },
  };
}

export function folds(options: FoldOptions = {}) {
  const field: FoldField = { kind: 'folds', options };

  return {
    ...lighting(field),
    palette(colors: FoldColor['colors']): FoldColor {
      return { folds: field, colors };
    },
    remap(min: number, max: number): FoldSize {
      return { folds: field, min, max };
    },
  };
}
