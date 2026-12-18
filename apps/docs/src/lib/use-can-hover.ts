import { useSyncExternalStore } from 'react';

const HOVER_QUERY = '(hover: hover) and (pointer: fine)';

function subscribeToHoverQuery(onChange: () => void): () => void {
  const query = window.matchMedia(HOVER_QUERY);

  query.addEventListener('change', onChange);

  return () => query.removeEventListener('change', onChange);
}

const readHoverQuery = () => window.matchMedia(HOVER_QUERY).matches;

const readServerHoverQuery = () => false;

export function useCanHover(): boolean {
  return useSyncExternalStore(subscribeToHoverQuery, readHoverQuery, readServerHoverQuery);
}
