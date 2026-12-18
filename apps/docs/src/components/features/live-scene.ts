import { type ComponentType, useEffect, useState } from 'react';

import { useReducedMotion } from 'motion/react';

import { useHasWebGpu } from '@/lib/use-has-webgpu';

export function createLiveScene<Props extends object>(
  load: () => Promise<{ default: ComponentType<Props> }>,
): () => ComponentType<Props> | null {
  let loaded: ComponentType<Props> | null = null;

  return function useLiveScene() {
    const hasWebGpu = useHasWebGpu();
    const reducedMotion = useReducedMotion() === true;
    const enabled = hasWebGpu && !reducedMotion;
    const [scene, setScene] = useState(() => loaded);

    useEffect(() => {
      if (!enabled || scene) return undefined;

      let cancelled = false;

      load()
        .then((module) => {
          loaded = module.default;
          if (!cancelled) setScene(() => module.default);
        })
        .catch(() => undefined);

      return () => {
        cancelled = true;
      };
    }, [enabled, scene]);

    return enabled ? scene : null;
  };
}
