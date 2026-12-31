'use client';

import { useSyncExternalStore } from 'react';

import type { CompositionStore } from '@/compositions/store';

export function useLoadedPreset(store: Pick<CompositionStore, 'subscribe' | 'getPreset'>): string {
  return useSyncExternalStore(store.subscribe, store.getPreset, store.getPreset);
}
