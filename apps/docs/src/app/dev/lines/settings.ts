import { INITIAL } from '@/app/components/wave-lines/params';

export const baseWidth = INITIAL.thickness * 0.02;

export const bandStyle = {
  width: baseWidth,
  front: 'first',
  opacity: INITIAL.opacity,
  flare: INITIAL.flare,
  flareRadius: INITIAL.flareRadius,
  colorDrift: INITIAL.colorDrift,
  colorSpace: INITIAL.colorSpace,
  breathing: INITIAL.breathing,
} as const;

export type View = 'wave' | 'noise' | 'voronoi';

export const noiseDefaults = { height: 0.18, detail: 0.32, drift: 0.75 };

export const glowDefaults = { width: 2, softness: 0.75, intensity: 1 };

export const noiseControls = [
  { key: 'height', label: 'Height', min: 0, max: 0.35, step: 0.01 },
  { key: 'detail', label: 'Detail', min: 0, max: 0.8, step: 0.01 },
  { key: 'drift', label: 'Drift', min: 0, max: 2, step: 0.05 },
] as const;

export const cellDefaults = {
  scale: 4,
  irregularity: 1,
  drift: 0.5,
  filled: true,
};

export const defaults = {
  frequency: INITIAL.frequency,
  stagger: 0.35,
  cyanWidth: baseWidth * 100,
  cells: cellDefaults,
  noise: noiseDefaults,
  glow: glowDefaults,
  backdrop: false,
};

export type Settings = typeof defaults & { front: 'first' | 'last' };

export const looks = [
  ['original', 'Original'],
  ['bare', 'Bare'],
  ['edge', 'Edge Glow'],
  ['bloom', 'Bloom'],
  ['both', 'Both'],
] as const;

export type Look = (typeof looks)[number][0];

export const lightingDefaults = {
  intensity: glowDefaults.intensity,
  strength: 0.05,
  threshold: 0.02,
  radius: 0.95,
};
