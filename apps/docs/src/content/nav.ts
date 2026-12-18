import { cache } from 'react';

import { getComponentsTree } from './catalog';
import { DOCS_HOME_URL, NAV } from './nav.config';
import { getMdxDocsPages } from './source';
import type {
  DocsBreadcrumb,
  DocsNeighbor,
  DocsPage,
  NavGroup,
  NavItem,
  ResolvedNavGroup,
  ResolvedNavItem,
  SidebarSection,
} from './types';

function isNavGroup(candidate: NavGroup | NavItem): candidate is NavGroup {
  return 'label' in candidate && 'items' in candidate;
}

function isResolvedGroup(
  candidate: ResolvedNavGroup | ResolvedNavItem,
): candidate is ResolvedNavGroup {
  return 'items' in candidate;
}

async function resolveItem(
  item: NavGroup | NavItem,
  pages: DocsPage[],
): Promise<Array<ResolvedNavGroup | ResolvedNavItem>> {
  if (isNavGroup(item)) {
    const resolvedChildren = await Promise.all(
      item.items.map((child) => resolveItem(child, pages)),
    );

    return [{ label: item.label, sidebar: item.sidebar, items: resolvedChildren.flat() }];
  }

  switch (item.kind) {
    case 'page': {
      const page = pages.find((candidatePage) => candidatePage.url === item.slug);

      if (!page || page.frontmatter.hidden) return [];

      return [{ label: page.frontmatter.navTitle, url: page.url }];
    }
    case 'link': {
      return [{ label: item.label, url: item.url }];
    }
    case 'section': {
      return pages
        .filter(
          (page) => page.frontmatter.section === item.collectsFrom && !page.frontmatter.hidden,
        )
        .map((page) => ({ label: page.frontmatter.navTitle, url: page.url }));
    }
    case 'taxonomy': {
      const tiers = await getComponentsTree();

      return tiers.map((tier) => ({
        label: tier.label,
        items: tier.groups.map((group) => ({
          label: group.label,
          items: group.items.map((record) => ({ label: record.label, url: record.url })),
        })),
      }));
    }
  }
}

export const getDocsNavTree = cache(async (): Promise<ResolvedNavGroup[]> => {
  const pages = await getMdxDocsPages();
  const resolved = await Promise.all(NAV.map((group) => resolveItem(group, pages)));

  return resolved.flat().filter(isResolvedGroup);
});

export const getDocsSidebarTree = cache(
  async (section: SidebarSection): Promise<ResolvedNavGroup[]> => {
    const groups = (await getDocsNavTree()).filter((group) => group.sidebar === section);

    if (section !== 'components') return groups;

    return groups
      .flatMap((group) => group.items.filter(isResolvedGroup))
      .flatMap((tier) => tier.items.filter(isResolvedGroup));
  },
);

interface FlatEntry {
  url: string;
  label: string;
  trail: string[];
}

function flatten(groups: ResolvedNavGroup[], trail: string[] = []): FlatEntry[] {
  const out: FlatEntry[] = [];

  for (const group of groups) {
    const groupTrail = [...trail, group.label];

    for (const item of group.items) {
      if ('items' in item) {
        out.push(...flatten([item], groupTrail));
      } else {
        out.push({ url: item.url, label: item.label, trail: groupTrail });
      }
    }
  }

  return out;
}

export const getDocsPrevNext = cache(
  async (page: DocsPage): Promise<{ prev: DocsNeighbor | null; next: DocsNeighbor | null }> => {
    const tree = await getDocsNavTree();
    const home = tree.find((group) => flatten([group]).some((item) => item.url === page.url));

    if (!home) return { prev: null, next: null };

    const flat = flatten(tree.filter((group) => group.sidebar === home.sidebar));
    const idx = flat.findIndex((item) => item.url === page.url);

    if (idx === -1) return { prev: null, next: null };
    const prev = idx > 0 ? flat[idx - 1] : undefined;
    const next = idx < flat.length - 1 ? flat[idx + 1] : undefined;

    return {
      prev: prev ? { url: prev.url, label: prev.label } : null,
      next: next ? { url: next.url, label: next.label } : null,
    };
  },
);

export const DOCS_TRAIL_ROOT: DocsBreadcrumb[] = [
  { label: 'Home', url: '/' },
  { label: 'Documentation', url: DOCS_HOME_URL },
];

export const getDocsBreadcrumbs = cache(async (page: DocsPage): Promise<DocsBreadcrumb[]> => {
  const tree = await getDocsNavTree();
  const flat = flatten(tree);
  const item = flat.find((i) => i.url === page.url);
  const current = { label: page.frontmatter.navTitle, url: page.url };

  if (!item) return [...DOCS_TRAIL_ROOT, current];

  return [...DOCS_TRAIL_ROOT, ...item.trail.map((label) => ({ label, url: null })), current];
});

export const getDocsHomeSections = cache(async (): Promise<ResolvedNavGroup[]> => {
  const tree = await getDocsNavTree();

  return tree.map((group) => {
    if (group.sidebar === 'components') {
      return { ...group, items: [{ label: 'React components', url: '/components' }] };
    }

    return {
      ...group,
      items: group.items.filter((item) => isResolvedGroup(item) || item.url !== DOCS_HOME_URL),
    };
  });
});
