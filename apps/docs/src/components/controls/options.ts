import type { SelectOption } from './SelectInput';

export const COLOR_SPACE_OPTIONS: readonly SelectOption[] = [
  { label: 'OKLab', value: 'oklab' },
  { label: 'OKLch', value: 'oklch' },
  { label: 'Linear', value: 'linear' },
  { label: 'LCH', value: 'lch' },
  { label: 'HSL', value: 'hsl' },
  { label: 'HSV', value: 'hsv' },
];

export const HUE_ARC_OPTIONS: readonly SelectOption[] = [
  { label: 'Shorter', value: 'shorter' },
  { label: 'Longer', value: 'longer' },
  { label: 'Increasing', value: 'increasing' },
  { label: 'Decreasing', value: 'decreasing' },
];
