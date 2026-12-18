'use client';

import { type ComponentType, useCallback } from 'react';

import godRaysStyles from '@/app/components/god-rays/demo.module.css';
import waveLinesStyles from '@/app/components/wave-lines/demo.module.css';
import type { FavoriteSlug } from '@/content/homepage';
import { useLoadedScene } from '@/lib/use-live-on-hover';

interface SceneProps {
  paused: boolean;
}

type Scene = ComponentType<SceneProps>;

interface FavoriteScene {
  load: () => Promise<{ default: Scene }>;
  backdrop?: string;
}

const FAVORITE_SCENES: Record<FavoriteSlug, FavoriteScene> = {
  'simplex-noise': { load: () => import('@/app/components/simplex-noise/scene') },
  'mesh-gradient': { load: () => import('@/app/components/mesh-gradient/scene') },
  'wave-lines': {
    load: () => import('@/app/components/wave-lines/scene'),
    backdrop: waveLinesStyles.demoBackdrop,
  },
  voronoi: { load: () => import('@/app/components/voronoi/scene') },
  dither: { load: () => import('@/app/components/dither/scene') },
  'god-rays': {
    load: () => import('@/app/components/god-rays/scene'),
    backdrop: godRaysStyles.demoBackdrop,
  },
  'led-wall': { load: () => import('@/app/components/led-wall/scene') },
};

const loadedScenes = new Map<FavoriteScene, Scene>();

function loadScene(favoriteScene: FavoriteScene): Promise<Scene> {
  return favoriteScene.load().then((module) => {
    loadedScenes.set(favoriteScene, module.default);

    return module.default;
  });
}

export function preloadFavoriteScenes(): void {
  for (const favoriteScene of Object.values(FAVORITE_SCENES)) {
    loadScene(favoriteScene).catch(() => undefined);
  }
}

export function favoriteSceneBackdrop(slug: FavoriteSlug): string | undefined {
  return FAVORITE_SCENES[slug].backdrop;
}

export function useFavoriteScene(slug: FavoriteSlug): Scene | null {
  const favoriteScene = FAVORITE_SCENES[slug];
  const load = useCallback(() => loadScene(favoriteScene), [favoriteScene]);

  return useLoadedScene(loadedScenes.get(favoriteScene) ?? null, load);
}
