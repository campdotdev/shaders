import type { NavGroup } from './types';

export const DOCS_HOME_URL = '/docs';

export const NAV: NavGroup[] = [
  {
    label: 'Overview',
    sidebar: 'docs',
    items: [
      { kind: 'link', label: 'Documentation', url: DOCS_HOME_URL },
      { kind: 'page', slug: '/getting-started' },
      { kind: 'page', slug: '/cli' },
      { kind: 'page', slug: '/changelog' },
      { kind: 'link', label: 'Palette', url: '/palette' },
    ],
  },
  {
    label: 'Components',
    sidebar: 'components',
    items: [{ kind: 'taxonomy' }],
  },
  {
    label: 'Guides',
    sidebar: 'docs',
    items: [{ kind: 'section', collectsFrom: 'guides' }],
  },
  {
    label: 'Frameworks',
    sidebar: 'docs',
    items: [
      {
        label: 'React',
        items: [
          { kind: 'page', slug: '/react/api' },
          { kind: 'section', collectsFrom: 'react.guides' },
        ],
      },
    ],
  },
  {
    label: 'Reference',
    sidebar: 'docs',
    items: [{ kind: 'section', collectsFrom: 'reference' }],
  },
];
