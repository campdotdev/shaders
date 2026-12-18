export interface VisibilityWatcher {
  isVisible(): boolean;
  subscribe(cb: (visible: boolean) => void): () => void;
  dispose(): void;
}

export function createVisibilityWatcher(): VisibilityWatcher {
  if (typeof document === 'undefined') {
    return {
      isVisible: () => true,
      subscribe: () => () => undefined,
      dispose: () => undefined,
    };
  }

  const subscriptions = new Set<(visible: boolean) => void>();
  const onChange = () => {
    const isVisible = document.visibilityState === 'visible';

    for (const listener of subscriptions) listener(isVisible);
  };

  document.addEventListener('visibilitychange', onChange);

  return {
    isVisible: () => document.visibilityState === 'visible',
    subscribe(listener) {
      subscriptions.add(listener);

      return () => subscriptions.delete(listener);
    },
    dispose() {
      document.removeEventListener('visibilitychange', onChange);
      subscriptions.clear();
    },
  };
}
