export interface IntersectionWatcher {
  isInView(): boolean;
  subscribe(cb: (inView: boolean) => void): () => void;
  dispose(): void;
}

export function createIntersectionWatcher(canvas: HTMLCanvasElement): IntersectionWatcher {
  if (typeof IntersectionObserver === 'undefined') {
    return {
      isInView: () => true,
      subscribe: () => () => undefined,
      dispose: () => undefined,
    };
  }

  const subscriptions = new Set<(inView: boolean) => void>();
  let inView = true;
  const observer = new IntersectionObserver(
    (entries) => {
      const next = entries.some((entry) => entry.isIntersecting);

      if (next === inView) return;
      inView = next;
      for (const listener of subscriptions) listener(inView);
    },
    { threshold: 0 },
  );

  observer.observe(canvas);

  return {
    isInView: () => inView,
    subscribe(listener) {
      subscriptions.add(listener);

      return () => subscriptions.delete(listener);
    },
    dispose() {
      observer.disconnect();
      subscriptions.clear();
    },
  };
}
