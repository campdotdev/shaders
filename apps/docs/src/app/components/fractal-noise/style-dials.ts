import { type FractalNoiseStyle, STYLE_DIAL_DEFAULTS } from '@camp-dev/shaders/defaults';

export const isFractalNoiseStyle = (value: unknown): value is FractalNoiseStyle =>
  typeof value === 'string' && value in STYLE_DIAL_DEFAULTS;

export function seedStyleDials(props: Record<string, unknown>): Record<string, unknown> {
  const dials = STYLE_DIAL_DEFAULTS[isFractalNoiseStyle(props.style) ? props.style : 'clouds'];

  return { contrast: dials.contrast, balance: dials.balance, ...props };
}
