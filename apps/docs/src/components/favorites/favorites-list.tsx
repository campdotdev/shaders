'use client';

import Image from 'next/image';
import Link from 'next/link';
import { type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react';

import { ShaderPoster } from '@camp-dev/shaders/poster';

import { usePauseHeroWhile } from '@/components/home-hero/hero-pause';
import type { Favorite, FavoriteSlug } from '@/content/homepage';
import { useCanHover } from '@/lib/use-can-hover';
import { useHasWebGpu } from '@/lib/use-has-webgpu';

import { CardTab } from './card-tab';
import { favoriteSceneBackdrop, preloadFavoriteScenes, useFavoriteScene } from './favorite-scenes';
import styles from './favorites.module.css';

type RevealStyle = CSSProperties & { '--reveal-index': number };

function revealStyle(index: number): RevealStyle {
  return { '--reveal-index': index + 1 };
}

type Engagement = 'pointer' | 'focus';

export function FavoritesList({
  favorites,
  labelledBy,
}: {
  favorites: Favorite[];
  labelledBy: string;
}) {
  const canGoLive = useCanGoLive();
  const listRef = useRef<HTMLUListElement>(null);
  const [mountedSlugs, setMountedSlugs] = useState<ReadonlySet<FavoriteSlug>>(() => new Set());
  const [lastEngagedSlug, setLastEngagedSlug] = useState<FavoriteSlug | null>(null);
  const [hoveredSlug, setHoveredSlug] = useState<FavoriteSlug | null>(null);
  const [focusedSlug, setFocusedSlug] = useState<FavoriteSlug | null>(null);
  const playingSlug =
    lastEngagedSlug !== null && (hoveredSlug === lastEngagedSlug || focusedSlug === lastEngagedSlug)
      ? lastEngagedSlug
      : (hoveredSlug ?? focusedSlug);

  usePreloadScenesNearView(listRef, canGoLive);
  usePauseHeroWhile(canGoLive && playingSlug !== null);

  const setEngaged = (slug: FavoriteSlug, engagement: Engagement, engaged: boolean) => {
    const setSlug = engagement === 'pointer' ? setHoveredSlug : setFocusedSlug;

    if (engaged) {
      setLastEngagedSlug(slug);
      setMountedSlugs((current) => (current.has(slug) ? current : new Set(current).add(slug)));
      setSlug(slug);
    } else {
      setSlug((current) => (current === slug ? null : current));
    }
  };

  return (
    <ul aria-labelledby={labelledBy} className={styles.list} ref={listRef}>
      {favorites.map((favorite, index) => (
        <li key={favorite.url} style={revealStyle(index)}>
          <FavoriteCard
            cardTabMounted={mountedSlugs.has(favorite.slug)}
            engaged={favorite.slug === hoveredSlug || favorite.slug === focusedSlug}
            favorite={favorite}
            onEngagedChange={(engagement, engaged) =>
              setEngaged(favorite.slug, engagement, engaged)
            }
            playing={favorite.slug === playingSlug}
            sceneMounted={canGoLive && mountedSlugs.has(favorite.slug)}
          />
        </li>
      ))}
    </ul>
  );
}

function FavoriteCard({
  favorite,
  engaged,
  cardTabMounted,
  sceneMounted,
  playing,
  onEngagedChange,
}: {
  favorite: Favorite;
  engaged: boolean;
  cardTabMounted: boolean;
  sceneMounted: boolean;
  playing: boolean;
  onEngagedChange: ((engagement: Engagement, engaged: boolean) => void) | undefined;
}) {
  return (
    <Link
      className={styles.card}
      href={favorite.url}
      onBlur={() => onEngagedChange?.('focus', false)}
      onFocus={(event) => {
        if (event.currentTarget.matches(':focus-visible')) onEngagedChange?.('focus', true);
      }}
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') onEngagedChange?.('pointer', true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'touch') onEngagedChange?.('pointer', false);
      }}
    >
      <div className={styles.window}>
        {sceneMounted && <LiveScene paused={!playing} slug={favorite.slug} />}
        {/* react-doctor-disable-next-line react-doctor/nextjs-image-missing-sizes */}
        <Image alt={favorite.label} className={styles.poster} fill src={favorite.poster} />
        {cardTabMounted && <CardTab shortName={favorite.shortName} shown={engaged} />}
      </div>
    </Link>
  );
}

function LiveScene({ slug, paused }: { slug: FavoriteSlug; paused: boolean }) {
  const Scene = useFavoriteScene(slug);
  const backdrop = favoriteSceneBackdrop(slug);
  const [painted, setPainted] = useState(false);
  const sceneRef = useRef<HTMLDivElement>(null);

  useCoverScale(sceneRef);

  return (
    <div
      aria-hidden
      className={`${styles.scene} ${backdrop ?? styles.ground}`}
      data-paused={paused || undefined}
      data-scene={painted ? 'painted' : 'loading'}
      ref={sceneRef}
      style={{ width: SCENE_SIZE.width, height: SCENE_SIZE.height }}
    >
      {Scene && (
        <ShaderPoster poster={<UntilFirstPaint onPaintedChange={setPainted} />}>
          <Scene paused={paused} />
        </ShaderPoster>
      )}
    </div>
  );
}

const SCENE_SIZE = { width: 320, height: 233 };

function useCoverScale(sceneRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const scene = sceneRef.current;
    const sceneWindow = scene?.parentElement;

    if (!scene || !sceneWindow) return;

    const observer = new ResizeObserver(() => {
      scene.style.scale = String(
        Math.max(
          sceneWindow.clientWidth / SCENE_SIZE.width,
          sceneWindow.clientHeight / SCENE_SIZE.height,
        ),
      );
    });

    observer.observe(sceneWindow);

    return () => observer.disconnect();
  }, [sceneRef]);
}

function UntilFirstPaint({ onPaintedChange }: { onPaintedChange: (painted: boolean) => void }) {
  useEffect(() => {
    onPaintedChange(false);

    return () => onPaintedChange(true);
  }, [onPaintedChange]);

  return null;
}

const PRELOAD_MARGIN = '200px';

function usePreloadScenesNearView(listRef: RefObject<HTMLUListElement | null>, enabled: boolean) {
  useEffect(() => {
    const firstCard = listRef.current?.firstElementChild;

    if (!enabled || !firstCard) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        preloadFavoriteScenes();
      },
      { rootMargin: PRELOAD_MARGIN },
    );

    observer.observe(firstCard);

    return () => observer.disconnect();
  }, [listRef, enabled]);
}

function useCanGoLive(): boolean {
  const canHover = useCanHover();

  return useHasWebGpu(canHover);
}
