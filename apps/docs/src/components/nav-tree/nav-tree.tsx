import Link from 'next/link';
import { type MouseEvent, type RefObject, useId } from 'react';

import type { ResolvedNavGroup } from '@/content/types';

type RowClickHandler = (event: MouseEvent<HTMLAnchorElement>) => void;

export interface NavTreeClassNames {
  group: string | undefined;
  groupHeader: string | undefined;
  list: string | undefined;
  row: string | undefined;
}

interface NavGroupProps {
  classNames: NavTreeClassNames;
  currentRowRef?: RefObject<HTMLAnchorElement | null>;
  group: ResolvedNavGroup;
  level: 2 | 3;
  onRowClick: RowClickHandler;
  pathname: string;
  scroll?: boolean;
}

export function NavGroup({
  classNames,
  currentRowRef,
  group,
  level,
  onRowClick,
  pathname,
  scroll,
}: NavGroupProps) {
  const headingId = useId();
  const Heading = level === 2 ? 'h2' : 'h3';

  return (
    <div className={classNames.group}>
      <Heading className={classNames.groupHeader} id={headingId}>
        {group.label}
      </Heading>
      <ul aria-labelledby={headingId} className={classNames.list}>
        {group.items.map((item) =>
          'items' in item ? (
            <li key={item.label}>
              <NavGroup
                classNames={classNames}
                currentRowRef={currentRowRef}
                group={item}
                level={3}
                onRowClick={onRowClick}
                pathname={pathname}
                scroll={scroll}
              />
            </li>
          ) : (
            <li key={item.url}>
              <Link
                aria-current={item.url === pathname ? 'page' : undefined}
                className={classNames.row}
                href={item.url}
                onClick={onRowClick}
                ref={item.url === pathname ? currentRowRef : undefined}
                scroll={scroll}
              >
                {item.label}
              </Link>
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
