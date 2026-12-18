'use client';

import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import type { ControlPath, ControlStore, PathSegment } from './store';

const StoreContext = createContext<ControlStore<object> | null>(null);
const PathPrefixContext = createContext<ControlPath>([]);

const CopySourceContext = createContext<ControlStore<object> | null>(null);
const PublishCopySourceContext = createContext<
  ((store: ControlStore<object> | null) => void) | null
>(null);

export function CopySourceProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<ControlStore<object> | null>(null);

  return (
    <PublishCopySourceContext.Provider value={setStore}>
      <CopySourceContext.Provider value={store}>{children}</CopySourceContext.Provider>
    </PublishCopySourceContext.Provider>
  );
}

export function useCopySource(): ControlStore<object> | null {
  return useContext(CopySourceContext);
}

const ListRowContext = createContext<readonly string[]>([]);

export function ControlsProvider({
  store,
  children,
}: {
  store: ControlStore<object>;
  children: ReactNode;
}) {
  const publish = useContext(PublishCopySourceContext);

  useEffect(() => {
    if (publish === null) return;

    publish(store);

    return () => publish(null);
  }, [publish, store]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function PathPrefixProvider({
  segments,
  children,
}: {
  segments: readonly PathSegment[];
  children: ReactNode;
}) {
  const parent = useContext(PathPrefixContext);
  const prefix = useMemo(
    () => [...parent, ...segments],
    [parent, JSON.stringify(segments)], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return <PathPrefixContext.Provider value={prefix}>{children}</PathPrefixContext.Provider>;
}

export function ListRowProvider({
  trail,
  children,
}: {
  trail: readonly string[];
  children: ReactNode;
}) {
  const value = useMemo(
    () => trail,
    [JSON.stringify(trail)], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return <ListRowContext.Provider value={value}>{children}</ListRowContext.Provider>;
}

export function useListRowTrail(): readonly string[] {
  return useContext(ListRowContext);
}

export function useControlStore(): ControlStore<object> {
  const store = useContext(StoreContext);

  if (store === null) {
    throw new Error('Control components must be rendered inside <ControlsProvider>.');
  }

  return store;
}

export function usePathPrefix(): ControlPath {
  return useContext(PathPrefixContext);
}
