import { paletteOklch } from '@/lib/palette';
import type { PositionedStop } from '@/lib/stops';

interface ReactiveGradient {
  angle: number;
  repeat: number;
  softness: number;
  swirl: number;
  scale: number;
  seed: number;
  stops: PositionedStop[];
}

export const REACTIVE_GRADIENT: ReactiveGradient = {
  angle: 225,
  repeat: 1,
  softness: 1,
  swirl: 0.9,
  scale: 1.5,
  seed: 0,
  stops: [
    { color: paletteOklch.violet[2], position: 0 },
    { color: paletteOklch.violet[6], position: 0.55 },
    { color: paletteOklch.purple[9], position: 0.8 },
    { color: paletteOklch.magenta[10], position: 1 },
  ],
};
