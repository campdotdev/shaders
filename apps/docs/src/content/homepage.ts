import { type ComponentCatalogRecord, getComponentsCatalog } from './catalog';
import type { ComponentSlug } from './components';

const FAVORITES = [
  'simplex-noise',
  'mesh-gradient',
  'wave-lines',
  'voronoi',
  'dither',
  'god-rays',
  'led-wall',
] as const satisfies readonly ComponentSlug[];

export type FavoriteSlug = (typeof FAVORITES)[number];

const CARD_POSTERS: Record<FavoriteSlug, string> = {
  'simplex-noise': '/posters/simplex-noise-card.png',
  'mesh-gradient': '/posters/mesh-gradient-card.jpg',
  'wave-lines': '/posters/wave-lines-card.jpg',
  voronoi: '/posters/voronoi-card.jpg',
  dither: '/posters/dither-card.jpg',
  'god-rays': '/posters/god-rays-card.jpg',
  'led-wall': '/posters/led-wall-card.jpg',
};

const SHORT_NAMES: Record<FavoriteSlug, string> = {
  'simplex-noise': 'Simplex',
  'mesh-gradient': 'Mesh',
  'wave-lines': 'Waves',
  voronoi: 'Voronoi',
  dither: 'Dither',
  'god-rays': 'God Rays',
  'led-wall': 'LED Wall',
};

export interface Favorite extends ComponentCatalogRecord {
  slug: FavoriteSlug;
  poster: string;
  shortName: string;
}

export async function getFavorites(): Promise<Favorite[]> {
  const catalog = await getComponentsCatalog();

  return FAVORITES.map((slug) => {
    const record = catalog.find((entry) => entry.url === `/components/${slug}`);

    if (!record) throw new Error(`Favorite ${slug} has no catalog record.`);

    return { ...record, slug, poster: CARD_POSTERS[slug], shortName: SHORT_NAMES[slug] };
  });
}

export type FeatureCardId = 'composable' | 'performant' | 'reactive' | 'extensible';

interface FeatureCard {
  id: FeatureCardId;
  title: string;
  description: string;
}

export const FEATURE_CARDS: readonly FeatureCard[] = [
  {
    id: 'composable',
    title: 'Composable',
    description: 'Stack shaders in a single scene to build the exact effect you want.',
  },
  {
    id: 'performant',
    title: 'Performant',
    description: 'Reduce browser overhead for your users with WebGPU rendering.',
  },
  {
    id: 'reactive',
    title: 'Reactive',
    description: 'Bring shaders to life with animation, cursor, and scroll inputs.',
  },
  {
    id: 'extensible',
    title: 'Extensible',
    description: 'Write your own shaders with the same TSL primitives our components use.',
  },
];
