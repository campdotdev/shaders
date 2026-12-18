'use client';

import { usePathname } from 'next/navigation';
import { type MouseEvent, useEffect, useRef } from 'react';

import navRowStyles from '@/components/nav-row/nav-row.module.css';
import { navigatesThisTab, treeNests } from '@/components/nav-tree/helpers';
import { NavGroup, type NavTreeClassNames } from '@/components/nav-tree/nav-tree';
import { ScrollArea } from '@/components/scroll-area/scroll-area';
import type { ResolvedNavGroup } from '@/content/types';

import styles from './docs-sidebar.module.css';

const TREE_CLASS_NAMES: NavTreeClassNames = {
  group: styles.group,
  groupHeader: styles.groupHeader,
  list: styles.list,
  row: `${navRowStyles.row} ${styles.row}`,
};

const FADE_THRESHOLD_PX = 16;

export function DocsSidebar({ tree }: { tree: ResolvedNavGroup[] }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);

  const nests = treeNests(tree);

  useEffect(() => {
    const nav = navRef.current;

    if (!nav) return;

    const measureOffset = () => {
      if (nav.offsetParent === null) return;

      const offset = Math.max(0, nav.getBoundingClientRect().top);

      nav.style.setProperty('--sidebar-offset', `${offset}px`);
    };

    measureOffset();
    window.addEventListener('scroll', measureOffset, { passive: true });
    window.addEventListener('resize', measureOffset);

    return () => {
      window.removeEventListener('scroll', measureOffset);
      window.removeEventListener('resize', measureOffset);
      nav.style.removeProperty('--sidebar-offset');
    };
  }, []);

  function pinSidebar(event: MouseEvent<HTMLAnchorElement>) {
    const shell = navRef.current?.parentElement;

    if (!navigatesThisTab(event) || !shell) return;

    const shellTop = shell.getBoundingClientRect().top + window.scrollY;

    if (window.scrollY > shellTop) window.scrollTo({ top: shellTop, behavior: 'instant' });
  }

  return (
    <nav aria-label="Docs" className={styles.sidebar} data-pagefind-ignore="all" ref={navRef}>
      <ScrollArea
        edgeFades="both"
        overflowEdgeThreshold={FADE_THRESHOLD_PX}
        viewportClassName={styles.viewport}
      >
        <div className={styles.tree} data-nests={nests || undefined}>
          {tree.map((group) => (
            <NavGroup
              classNames={TREE_CLASS_NAMES}
              group={group}
              key={group.label}
              level={2}
              onRowClick={pinSidebar}
              pathname={pathname}
              scroll={false}
            />
          ))}
        </div>
      </ScrollArea>
    </nav>
  );
}
