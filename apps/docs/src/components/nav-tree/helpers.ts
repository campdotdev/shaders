import type { MouseEvent } from 'react';

import type { ResolvedNavGroup } from '@/content/types';

export function treeNests(tree: ResolvedNavGroup[]): boolean {
  return tree.some((group) => group.items.some((item) => 'items' in item));
}

export function navigatesThisTab(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
