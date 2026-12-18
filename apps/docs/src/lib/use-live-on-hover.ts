'use client';

import { type FocusEvent, type PointerEvent, type RefObject, useEffect, useState } from 'react';

import { useCanHover } from './use-can-hover';

type Engagement = 'pointer' | 'focus';

export type OnEngagedChange = (engagement: Engagement, engaged: boolean) => void;

interface LiveOnHover<Slug extends string> {
  canGoLive: boolean;
  mountedSlugs: ReadonlySet<Slug>;
  playingSlug: Slug | null;
  isEngaged: (slug: Slug) => boolean;
  setEngaged: (slug: Slug, engagement: Engagement, engaged: boolean) => void;
}

export function useLiveOnHover<Slug extends string>(
  listRef: RefObject<HTMLElement | null>,
  preload: () => void,
): LiveOnHover<Slug> {
  const canGoLive = useCanGoLive();
  const [mountedSlugs, setMountedSlugs] = useState<ReadonlySet<Slug>>(() => new Set());
  const [lastEngagedSlug, setLastEngagedSlug] = useState<Slug | null>(null);
  const [hoveredSlug, setHoveredSlug] = useState<Slug | null>(null);
  const [focusedSlug, setFocusedSlug] = useState<Slug | null>(null);
  const playingSlug =
    lastEngagedSlug !== null && (hoveredSlug === lastEngagedSlug || focusedSlug === lastEngagedSlug)
      ? lastEngagedSlug
      : (hoveredSlug ?? focusedSlug);

  usePreloadScenesNearView(listRef, canGoLive, preload);

  const setEngaged = (slug: Slug, engagement: Engagement, engaged: boolean) => {
    const setSlug = engagement === 'pointer' ? setHoveredSlug : setFocusedSlug;

    if (engaged) {
      setLastEngagedSlug(slug);
      setMountedSlugs((current) => (current.has(slug) ? current : new Set(current).add(slug)));
      setSlug(slug);
    } else {
      setSlug((current) => (current === slug ? null : current));
    }
  };

  return {
    canGoLive,
    mountedSlugs,
    playingSlug,
    isEngaged: (slug) => slug === hoveredSlug || slug === focusedSlug,
    setEngaged,
  };
}

export function engagementHandlers(onEngagedChange: OnEngagedChange) {
  return {
    onBlur: () => onEngagedChange('focus', false),
    onFocus: (event: FocusEvent<HTMLElement>) => {
      if (event.currentTarget.matches(':focus-visible')) onEngagedChange('focus', true);
    },
    onPointerEnter: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== 'touch') onEngagedChange('pointer', true);
    },
    onPointerLeave: (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType !== 'touch') onEngagedChange('pointer', false);
    },
  };
}

export function useLoadedScene<Scene>(
  cached: Scene | null,
  load: () => Promise<Scene>,
): Scene | null {
  const [scene, setScene] = useState(() => cached);

  useEffect(() => {
    if (scene !== null) return;

    let cancelled = false;

    void load()
      .catch(() => null)
      .then((loaded) => {
        if (!cancelled && loaded !== null) setScene(() => loaded);
      });

    return () => {
      cancelled = true;
    };
  }, [load, scene]);

  return scene;
}

const PRELOAD_MARGIN = '200px';

function usePreloadScenesNearView(
  listRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  preload: () => void,
) {
  useEffect(() => {
    const firstCard = listRef.current?.firstElementChild;

    if (!enabled || !firstCard) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        preload();
      },
      { rootMargin: PRELOAD_MARGIN },
    );

    observer.observe(firstCard);

    return () => observer.disconnect();
  }, [listRef, enabled, preload]);
}

function useCanGoLive(): boolean {
  const canHover = useCanHover();
  const [hasWebGpu, setHasWebGpu] = useState(false);

  useEffect(() => {
    if (!canHover || !('gpu' in navigator)) return;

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
  }, [canHover]);

  return canHover && hasWebGpu;
}
