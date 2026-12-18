'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useId, useRef } from 'react';

import { ShaderPoster } from '@camp-dev/shaders/poster';

import type { CompositionScene as CompositionSceneComponent } from '@/compositions/composition-scene';
import type { Composition } from '@/compositions/define';
import { compositionPoster } from '@/compositions/posters';
import {
  engagementHandlers,
  type OnEngagedChange,
  useLiveOnHover,
  useLoadedScene,
} from '@/lib/use-live-on-hover';

import styles from './page.module.css';

export function GalleryGrid({ compositions }: { compositions: readonly Composition[] }) {
  const listRef = useRef<HTMLUListElement>(null);
  const { canGoLive, mountedSlugs, playingSlug, setEngaged } = useLiveOnHover<string>(
    listRef,
    preloadCompositionScene,
  );

  return (
    <ul className={styles.grid} ref={listRef}>
      {compositions.map((composition) => (
        <li key={composition.slug}>
          <GalleryCard
            composition={composition}
            onEngagedChange={(engagement, engaged) =>
              setEngaged(composition.slug, engagement, engaged)
            }
            playing={composition.slug === playingSlug}
            sceneMounted={canGoLive && mountedSlugs.has(composition.slug)}
          />
        </li>
      ))}
    </ul>
  );
}

function GalleryCard({
  composition,
  sceneMounted,
  playing,
  onEngagedChange,
}: {
  composition: Composition;
  sceneMounted: boolean;
  playing: boolean;
  onEngagedChange: OnEngagedChange;
}) {
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  return (
    <Link
      aria-describedby={descriptionId}
      aria-labelledby={titleId}
      className={styles.card}
      href={`/gallery/${composition.slug}`}
      {...engagementHandlers(onEngagedChange)}
    >
      <div className={styles.window}>
        <ShaderPoster
          poster={
            // react-doctor-disable-next-line react-doctor/nextjs-image-missing-sizes
            <Image
              alt=""
              className={styles.poster}
              fill
              src={compositionPoster(composition.slug)}
            />
          }
        >
          {sceneMounted && <LiveScene composition={composition} paused={!playing} />}
        </ShaderPoster>
      </div>
      <span className={styles.title} id={titleId}>
        {composition.title}
      </span>
      <span className={styles.description} id={descriptionId}>
        {composition.description}
      </span>
    </Link>
  );
}

function LiveScene({ composition, paused }: { composition: Composition; paused: boolean }) {
  const Scene = useCompositionScene();

  return (
    <div aria-hidden className={styles.scene} data-paused={paused || undefined}>
      {Scene && <Scene composition={composition} paused={paused} />}
    </div>
  );
}

type Scene = typeof CompositionSceneComponent;

let loadedScene: Scene | null = null;

function loadCompositionScene(): Promise<Scene> {
  return import('@/compositions/composition-scene').then((module) => {
    loadedScene = module.CompositionScene;

    return module.CompositionScene;
  });
}

function preloadCompositionScene(): void {
  loadCompositionScene().catch(() => undefined);
}

const useCompositionScene = () => useLoadedScene(loadedScene, loadCompositionScene);
