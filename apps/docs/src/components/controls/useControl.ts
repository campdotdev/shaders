'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';

import { useControlStore, usePathPrefix } from './context';
import { type ControlPath, normalizePath, type PathInput } from './store';

export function useResolvedPath(path: PathInput): ControlPath {
  const prefix = usePathPrefix();
  const normalized = normalizePath(path);
  const key = JSON.stringify(normalized);

  return useMemo(
    () => [...prefix, ...normalized],
    [prefix, key], // eslint-disable-line react-hooks/exhaustive-deps
  );
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
export function usePropValue<TValue>(path: PathInput): TValue {
  const store = useControlStore();
  const resolved = useResolvedPath(path);

  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const read = useCallback(() => store.getAtPath(resolved) as TValue, [store, resolved]);

  return useSyncExternalStore(store.subscribe, read, read);
}

export function useSetProp(): (path: PathInput, value: unknown) => void {
  const store = useControlStore();
  const prefix = usePathPrefix();

  return useCallback(
    (path, value) => {
      store.setAtPath([...prefix, ...normalizePath(path)], value);
    },
    [store, prefix],
  );
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
export function useSnapshot<TParams extends object>(): TParams {
  const store = useControlStore();

  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const read = useCallback(() => store.getSnapshot() as TParams, [store]);

  return useSyncExternalStore(store.subscribe, read, read);
}

export function useResetControls(): () => void {
  const store = useControlStore();

  return useCallback(() => {
    store.reset();
  }, [store]);
}
