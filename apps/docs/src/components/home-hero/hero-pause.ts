import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';

export interface HeroPause {
  pause: () => () => void;
  subscribe: (onChange: () => void) => () => void;
  isPaused: () => boolean;
}

export function createHeroPause(): HeroPause {
  let pauses = 0;
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };

  return {
    pause() {
      let released = false;

      pauses += 1;
      if (pauses === 1) notify();

      return () => {
        if (released) return;
        released = true;
        pauses -= 1;
        if (pauses === 0) notify();
      };
    },
    subscribe(onChange) {
      listeners.add(onChange);

      return () => listeners.delete(onChange);
    },
    isPaused: () => pauses > 0,
  };
}

const readServerPaused = () => false;

export function useIsHeroPaused(heroPause: HeroPause): boolean {
  return useSyncExternalStore(heroPause.subscribe, heroPause.isPaused, readServerPaused);
}

export const HeroPauseContext = createContext<HeroPause | null>(null);

function useHeroPause() {
  return useContext(HeroPauseContext);
}

export function usePauseHeroWhile(paused: boolean) {
  const heroPause = useHeroPause();

  useEffect(() => (paused && heroPause ? heroPause.pause() : undefined), [paused, heroPause]);
}
