const TIER_SLUGS = ['sources', 'effects'] as const;

type TierSlug = (typeof TIER_SLUGS)[number];

const TIERS: Record<TierSlug, { label: string }> = {
  sources: { label: 'Sources' },
  effects: { label: 'Effects' },
};

const CATEGORY_SLUGS = [
  'gradients',
  'noise',
  'patterns',
  'scenes',
  'warp',
  'lens-film',
  'retro-glitch',
  'transitions',
  'cursor',
] as const;

export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

export const CATEGORIES: Record<CategorySlug, { label: string; tier: TierSlug }> = {
  gradients: { label: 'Gradients', tier: 'sources' },
  noise: { label: 'Noise', tier: 'sources' },
  patterns: { label: 'Patterns', tier: 'sources' },
  scenes: { label: 'Scenes', tier: 'sources' },
  warp: { label: 'Warp', tier: 'effects' },
  'lens-film': { label: 'Lens & Film', tier: 'effects' },
  'retro-glitch': { label: 'Retro & Glitch', tier: 'effects' },
  transitions: { label: 'Transitions', tier: 'effects' },
  cursor: { label: 'Cursor', tier: 'effects' },
};

export interface TaxonomyGroup<Record> {
  slug: CategorySlug;
  label: string;
  items: Record[];
}

export interface TaxonomyTier<Record> {
  slug: TierSlug;
  label: string;
  groups: Array<TaxonomyGroup<Record>>;
}

export function groupByTaxonomy<Record extends { category: CategorySlug; label: string }>(
  records: readonly Record[],
): Array<TaxonomyTier<Record>> {
  const tiers: Array<TaxonomyTier<Record>> = [];

  for (const tierSlug of TIER_SLUGS) {
    const groups: Array<TaxonomyGroup<Record>> = [];

    for (const categorySlug of CATEGORY_SLUGS) {
      const category = CATEGORIES[categorySlug];

      if (category.tier !== tierSlug) continue;
      const items = records
        .filter((record) => record.category === categorySlug)
        .sort((a, b) => a.label.localeCompare(b.label));

      if (items.length > 0) groups.push({ slug: categorySlug, label: category.label, items });
    }

    if (groups.length > 0) tiers.push({ slug: tierSlug, label: TIERS[tierSlug].label, groups });
  }

  return tiers;
}

export function flattenTaxonomy<Record>(tiers: ReadonlyArray<TaxonomyTier<Record>>): Record[] {
  return tiers.flatMap((tier) => tier.groups.flatMap((group) => group.items));
}
