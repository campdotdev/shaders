import Link from 'next/link';

import { ChevronDownIcon } from '@/components/icons/chevron-down';
import textButtonStyles from '@/components/text-button/text-button.module.css';
import type { DocsNeighbor } from '@/content/types';

import styles from './pagination.module.css';

interface PaginationProps {
  prev: DocsNeighbor | null;
  next: DocsNeighbor | null;
  className?: string;
}

export function Pagination({ prev, next, className }: PaginationProps) {
  if (!prev && !next) return null;

  return (
    <nav
      aria-label="Previous and next page"
      className={join(styles.pagination, className)}
      data-pagefind-ignore="all"
    >
      {prev ? (
        <Link className={join(textButtonStyles.box, textButtonStyles.button)} href={prev.url}>
          <ChevronDownIcon className={styles.chevronPrevious} />
          {prev.label}
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link className={join(textButtonStyles.box, textButtonStyles.button)} href={next.url}>
          {next.label}
          <ChevronDownIcon className={styles.chevronNext} />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

function join(...classes: Array<string | undefined>) {
  return classes.filter(Boolean).join(' ');
}
