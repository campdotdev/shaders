import { palette } from '@/lib/palette';

export function swatchBorder(surface: 'dark' | 'light'): string {
  return `1px solid ${surface === 'dark' ? palette.gray[6] : palette.gray[9]}`;
}
