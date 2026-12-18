import Link from 'next/link';

import { CaretRightIcon } from '@/components/icons/caret-right';
import type { DocsBreadcrumb } from '@/content/types';

import styles from './breadcrumbs.module.css';

interface BreadcrumbsProps {
  crumbs: DocsBreadcrumb[];
  className?: string;
}

export function Breadcrumbs({ crumbs, className }: BreadcrumbsProps) {
  if (crumbs.length === 0) return null;

  const last = crumbs.length - 1;

  return (
    <nav aria-label="Breadcrumb" className={className} data-pagefind-ignore="all">
      <ol className={styles.list}>
        {crumbs.map((crumb, index) => (
          // react-doctor-disable-next-line react-doctor/no-array-index-as-key
          <li className={styles.crumb} key={`${index}-${crumb.label}`}>
            {index === last ? (
              <span aria-current="page" className={styles.current}>
                {crumb.label}
              </span>
            ) : (
              <Ancestor crumb={crumb} />
            )}
            {index < last && <CaretRightIcon className={styles.separator} />}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Ancestor({ crumb }: { crumb: DocsBreadcrumb }) {
  if (crumb.url === null || crumb.url === '') {
    return <span className={styles.label}>{crumb.label}</span>;
  }

  return (
    <Link className={styles.link} href={crumb.url}>
      {crumb.label}
    </Link>
  );
}
