import { uniform } from 'three/tsl';

export type ReducedMotionPolicy = 'auto' | 'off' | 'slow' | 'paused';

export interface ReducedMotionWatcher {
  scale(): number;
  subscribe(cb: (scale: number) => void): () => void;
  dispose(): void;
}

interface InternalWatcher extends ReducedMotionWatcher {
  recompute(): void;
}

interface PolicyState {
  policy: ReducedMotionPolicy;
  watchers: Set<InternalWatcher>;
}

const state: PolicyState = {
  policy: 'auto',
  watchers: new Set(),
};

export function setReducedMotionPolicy(policy: ReducedMotionPolicy): void {
  if (state.policy === policy) return;
  state.policy = policy;
  for (const watcher of state.watchers) watcher.recompute();
}

export function getReducedMotionPolicy(): ReducedMotionPolicy {
  return state.policy;
}

const computeScale = (mqlMatches: boolean): number => {
  switch (state.policy) {
    case 'off':
      return 1;
    case 'slow':
      return 0.3;
    case 'paused':
      return 0;
    case 'auto':
      return mqlMatches ? 0.3 : 1;
  }
};

export function createReducedMotionWatcher(): ReducedMotionWatcher {
  if (typeof matchMedia !== 'function') {
    return {
      scale: () => computeScale(false),
      subscribe: (listener) => {
        void listener;

        return () => undefined;
      },
      dispose: () => undefined,
    };
  }

  const mediaQueryList = matchMedia('(prefers-reduced-motion: reduce)');
  const subscriptions = new Set<(scale: number) => void>();
  let lastComputedScale = computeScale(mediaQueryList.matches);

  const onChange = () => {
    const next = computeScale(mediaQueryList.matches);

    if (next !== lastComputedScale) {
      lastComputedScale = next;
      for (const listener of subscriptions) listener(next);
    }
  };

  mediaQueryList.addEventListener('change', onChange);

  const watcher: InternalWatcher = {
    scale: () => lastComputedScale,
    subscribe(listener) {
      subscriptions.add(listener);

      return () => subscriptions.delete(listener);
    },
    recompute() {
      const next = computeScale(mediaQueryList.matches);

      if (next !== lastComputedScale) {
        lastComputedScale = next;
        for (const listener of subscriptions) listener(next);
      }
    },
    dispose() {
      mediaQueryList.removeEventListener('change', onChange);
      subscriptions.clear();
      state.watchers.delete(watcher);
    },
  };

  state.watchers.add(watcher);

  return watcher;
}

let globalScaleUniform: ReturnType<typeof uniform<number>> | null = null;
let globalWatcher: ReducedMotionWatcher | null = null;

export function getReducedMotionTimeScale(): ReturnType<typeof uniform<number>> {
  if (globalScaleUniform === null) {
    globalWatcher = createReducedMotionWatcher();
    globalScaleUniform = uniform(globalWatcher.scale());
    globalWatcher.subscribe((s) => {
      if (globalScaleUniform === null) return;
      globalScaleUniform.value = s;
    });
  }

  return globalScaleUniform;
}

export const resetReducedMotionForTests = () => {
  globalWatcher?.dispose();
  globalWatcher = null;
  globalScaleUniform = null;
};
