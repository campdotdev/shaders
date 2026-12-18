import { createContext, useContext, useSyncExternalStore } from 'react';

export interface HeroPause {
  setPaused: (paused: boolean) => void;
  subscribe: (onChange: () => void) => () => void;
  isPaused: () => boolean;
}

export function createHeroPause(): HeroPause {
  let paused = false;
  const listeners = new Set<() => void>();

  return {
    setPaused(next) {
      if (next === paused) return;
      paused = next;
      for (const listener of listeners) listener();
    },
    subscribe(onChange) {
      listeners.add(onChange);

      return () => listeners.delete(onChange);
    },
    isPaused: () => paused,
  };
}

const readServerPaused = () => false;

export function useIsHeroPaused(heroPause: HeroPause): boolean {
  return useSyncExternalStore(heroPause.subscribe, heroPause.isPaused, readServerPaused);
}

export const HeroPauseContext = createContext<HeroPause | null>(null);

export function useHeroPause() {
  return useContext(HeroPauseContext);
}
