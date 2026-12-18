'use client';

import Image from 'next/image';
import Link from 'next/link';
import { type CSSProperties, type RefObject, useEffect, useRef, useState } from 'react';

import { ShaderPoster } from '@camp-dev/shaders/poster';

import { useHeroPause } from '@/components/home-hero/hero-pause';
import type { Favorite, FavoriteSlug } from '@/content/homepage';
import { engagementHandlers, type OnEngagedChange, useLiveOnHover } from '@/lib/use-live-on-hover';

import { CardTab } from './card-tab';
import { favoriteSceneBackdrop, preloadFavoriteScenes, useFavoriteScene } from './favorite-scenes';
import styles from './favorites.module.css';

type RevealStyle = CSSProperties & { '--reveal-index': number };

function revealStyle(index: number): RevealStyle {
  return { '--reveal-index': index + 1 };
}

export function FavoritesList({
  favorites,
  labelledBy,
}: {
  favorites: Favorite[];
  labelledBy: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const { canGoLive, mountedSlugs, playingSlug, isEngaged, setEngaged } =
    useLiveOnHover<FavoriteSlug>(listRef, preloadFavoriteScenes);

  usePauseHeroWhilePlaying(canGoLive && playingSlug !== null);

  return (
    <ul aria-labelledby={labelledBy} className={styles.list} ref={listRef}>
      {favorites.map((favorite, index) => (
        <li key={favorite.url} style={revealStyle(index)}>
          <FavoriteCard
            cardTabMounted={mountedSlugs.has(favorite.slug)}
            engaged={isEngaged(favorite.slug)}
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
  onEngagedChange: OnEngagedChange;
}) {
  return (
    <Link className={styles.card} href={favorite.url} {...engagementHandlers(onEngagedChange)}>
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

function usePauseHeroWhilePlaying(playing: boolean) {
  const heroPause = useHeroPause();

  useEffect(() => {
    if (!playing || !heroPause) return undefined;
    heroPause.setPaused(true);

    return () => heroPause.setPaused(false);
  }, [playing, heroPause]);
}
