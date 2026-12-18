import { cache } from 'react';

import { COMPONENTS } from './components';
import type { ComponentMeta } from './components';
import { groupByTaxonomy } from './taxonomy';
import type { CategorySlug, TaxonomyTier } from './taxonomy';

interface CatalogRecord {
  url: string;
  label: string;
  description: string;
  order: number;
  tags: string[];
}

export interface ComponentCatalogRecord extends CatalogRecord {
  category: CategorySlug;
  componentName: string;
  thumbnail: string;
}

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function prettifySlug(slug: string): string {
  return slug.split('-').map(capitalize).join(' ');
}

function pascalizeSlug(slug: string): string {
  return slug.split('-').map(capitalize).join('');
}

export function slugForComponentName(componentName: string): string | undefined {
  return Object.keys(COMPONENTS).find((slug) => pascalizeSlug(slug) === componentName);
}

function thumbnailUrl(slug: string): string {
  return `/posters/${slug}.thumb.webp`;
}

// eslint-disable-next-line @typescript-eslint/require-await
export const getComponentsCatalog = cache(async (): Promise<ComponentCatalogRecord[]> => {
  return (Object.entries(COMPONENTS) as Array<[string, ComponentMeta]>)
    .sort(([slugA], [slugB]) => slugA.localeCompare(slugB))
    .map(([slug, info], index) => ({
      url: `/components/${slug}`,
      label: info.label ?? prettifySlug(slug),
      componentName: pascalizeSlug(slug),
      thumbnail: thumbnailUrl(slug),
      description: info.description,
      category: info.category,
      order: index * 10,
      tags: [],
    }));
});

export const getComponentsTree = cache(
  async (): Promise<Array<TaxonomyTier<ComponentCatalogRecord>>> =>
    groupByTaxonomy(await getComponentsCatalog()),
);
