import { useEffect, useState } from 'react';

export function useHasWebGpu(enabled = true): boolean {
  const [hasWebGpu, setHasWebGpu] = useState(false);

  useEffect(() => {
    if (!enabled || !('gpu' in navigator)) return;

    let cancelled = false;

    void navigator.gpu
      .requestAdapter()
      .catch(() => null)
      .then((adapter) => {
        if (!cancelled) setHasWebGpu(adapter !== null);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return enabled && hasWebGpu;
}
