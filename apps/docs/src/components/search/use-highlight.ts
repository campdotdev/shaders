import { type KeyboardEvent, useEffect, useRef, useState } from 'react';

import type { SearchResult } from './use-search-backend';

const ARROW_MOVES = new Map<string, (index: number, resultCount: number) => number>([
  ['ArrowDown', (index, resultCount) => Math.min(index + 1, Math.max(0, resultCount - 1))],
  ['ArrowUp', (index) => Math.max(0, index - 1)],
]);

export function resultOptionId(index: number): string {
  return `search-result-${index}`;
}

export function useHighlight(results: SearchResult[], onChoose: (url: string) => void) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const selectionSourceRef = useRef<'keyboard' | 'pointer'>('keyboard');

  const openHighlighted = (event: KeyboardEvent<HTMLInputElement>) => {
    const target = results[selectedIndex];

    if (!target) return;
    event.preventDefault();
    onChoose(target.url);
  };

  const onInputKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'Enter') {
      openHighlighted(event);

      return;
    }
    const move = ARROW_MOVES.get(event.key);

    if (!move) return;
    event.preventDefault();
    selectionSourceRef.current = 'keyboard';
    setSelectedIndex((index) => move(index, results.length));
  };

  const highlightFromPointer = (index: number) => {
    selectionSourceRef.current = 'pointer';
    setSelectedIndex(index);
  };

  const resetHighlight = () => setSelectedIndex(0);

  useEffect(() => {
    const list = listRef.current;

    if (!list || selectionSourceRef.current === 'pointer') return;
    const selected = list.children[selectedIndex];

    if (selected instanceof HTMLElement) selected.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const activeOptionId = results[selectedIndex] ? resultOptionId(selectedIndex) : undefined;

  return {
    activeOptionId,
    highlightFromPointer,
    listRef,
    onInputKey,
    resetHighlight,
    selectedIndex,
  };
}
