import { createContext, useContext } from 'react';

import type { MotionValue } from 'motion/react';

export const HeroProgressContext = createContext<MotionValue<number> | null>(null);

export function useHeroProgress() {
  return useContext(HeroProgressContext);
}
