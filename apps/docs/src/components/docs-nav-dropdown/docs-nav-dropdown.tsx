'use client';

import { usePathname } from 'next/navigation';
import { type MouseEvent, useLayoutEffect, useRef, useState } from 'react';

import { Collapsible } from '@base-ui/react/collapsible';

import { ChevronDownIcon } from '@/components/icons/chevron-down';
import { navigatesThisTab, treeNests } from '@/components/nav-tree/helpers';
import { NavGroup, type NavTreeClassNames } from '@/components/nav-tree/nav-tree';
import { ScrollArea } from '@/components/scroll-area/scroll-area';
import type { ResolvedNavGroup, ResolvedNavItem } from '@/content/types';

import styles from './docs-nav-dropdown.module.css';

const TREE_CLASS_NAMES: NavTreeClassNames = {
  group: styles.group,
  groupHeader: styles.groupHeader,
  list: styles.list,
  row: styles.row,
};

interface DocsNavDropdownProps {
  tree: ResolvedNavGroup[];
  fallbackLabel: string;
}

const FADE_THRESHOLD_PX = 16;

function syncFadeEdges(viewport: HTMLElement, body: HTMLElement) {
  const maxScroll = viewport.scrollHeight - viewport.clientHeight;
  const scrollable = maxScroll > 0;
  const fromStart = viewport.scrollTop;
  const fromEnd = maxScroll - fromStart;

  body.toggleAttribute('data-fade-top', scrollable && fromStart > FADE_THRESHOLD_PX);
  body.toggleAttribute('data-fade-bottom', scrollable && fromEnd > FADE_THRESHOLD_PX);
}

export function DocsNavDropdown({ tree, fallbackLabel }: DocsNavDropdownProps) {
  const pathname = usePathname();

  const [openedOn, setOpenedOn] = useState<string | null>(null);

  if (openedOn !== null && openedOn !== pathname) setOpenedOn(null);

  const open = openedOn === pathname;
  const closeOnNavigate = (event: MouseEvent<HTMLAnchorElement>) => {
    if (navigatesThisTab(event)) setOpenedOn(null);
  };

  const viewportRef = useRef<HTMLDivElement>(null);
  const currentRowRef = useRef<HTMLAnchorElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const body = bodyRef.current;

    if (!open || !viewport || !body) return;

    const row = currentRowRef.current;

    if (row) {
      const rowTop =
        row.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop;

      viewport.scrollTop = rowTop - (viewport.clientHeight - row.offsetHeight) / 2;
    }

    syncFadeEdges(viewport, body);

    let armFades = requestAnimationFrame(() => {
      armFades = requestAnimationFrame(() => body.setAttribute('data-fades-animate', ''));
    });

    const syncEdges = () => syncFadeEdges(viewport, body);
    const resizeObserver = new ResizeObserver(syncEdges);

    viewport.addEventListener('scroll', syncEdges);
    resizeObserver.observe(viewport);

    return () => {
      cancelAnimationFrame(armFades);
      viewport.removeEventListener('scroll', syncEdges);
      resizeObserver.disconnect();
    };
  }, [open]);

  const nests = treeNests(tree);

  return (
    <Collapsible.Root
      className={styles.root}
      onOpenChange={(next) => setOpenedOn(next ? pathname : null)}
      open={open}
    >
      <Collapsible.Trigger className={styles.trigger}>
        {findLabel(tree, pathname) ?? fallbackLabel}
        <ChevronDownIcon className={styles.chevron} />
      </Collapsible.Trigger>
      <Collapsible.Panel className={styles.panel}>
        <div className={styles.body} ref={bodyRef}>
          <ScrollArea edgeFades="manual" viewportRef={viewportRef}>
            <nav
              aria-label="Docs menu"
              className={styles.tree}
              data-nests={nests || undefined}
              data-pagefind-ignore="all"
            >
              {tree.map((group) => (
                <NavGroup
                  classNames={TREE_CLASS_NAMES}
                  currentRowRef={currentRowRef}
                  group={group}
                  key={group.label}
                  level={2}
                  onRowClick={closeOnNavigate}
                  pathname={pathname}
                />
              ))}
            </nav>
          </ScrollArea>
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

function findLabel(
  groups: Array<ResolvedNavGroup | ResolvedNavItem>,
  pathname: string,
): string | null {
  for (const entry of groups) {
    if ('items' in entry) {
      const nested = findLabel(entry.items, pathname);

      if (nested !== null) return nested;
    } else if (entry.url === pathname) {
      return entry.label;
    }
  }

  return null;
}
