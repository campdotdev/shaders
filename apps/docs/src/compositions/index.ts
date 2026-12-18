import { bitComet } from './bit-comet/composition';
import type { Composition } from './define';
import { drift } from './drift/composition';
import { reededGlass } from './reeded-glass/composition';
import { slipstream } from './slipstream/composition';

export const COMPOSITIONS: readonly Composition[] = [reededGlass, bitComet, drift, slipstream];

export function findComposition(slug: string): Composition | undefined {
  return COMPOSITIONS.find((composition) => composition.slug === slug);
}
