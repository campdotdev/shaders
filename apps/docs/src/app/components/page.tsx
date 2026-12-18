import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { useId } from 'react';

import { Breadcrumbs } from '@/components/breadcrumbs/breadcrumbs';
import visuallyHiddenStyles from '@/components/visually-hidden/visually-hidden.module.css';
import { type ComponentCatalogRecord, getComponentsTree } from '@/content/catalog';
import { DOCS_TRAIL_ROOT } from '@/content/nav';
import type { TaxonomyGroup } from '@/content/taxonomy';
import type { DocsBreadcrumb } from '@/content/types';

import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Components',
  description: 'Tier 1 shader components, imported from @camp-dev/shaders and tuned through props.',
};

const crumbs: DocsBreadcrumb[] = [...DOCS_TRAIL_ROOT, { label: 'Components', url: '/components' }];

const THUMBNAIL_SIZE = 62;

export default async function ComponentsIndex() {
  const groups = (await getComponentsTree()).flatMap((tier) => tier.groups);

  return (
    <article>
      <Breadcrumbs className={styles.breadcrumbs} crumbs={crumbs} />
      <h1 className={visuallyHiddenStyles.srOnly}>Components</h1>
      <div data-pagefind-ignore="all">
        {groups.map((group) => (
          <CategorySection group={group} key={group.slug} />
        ))}
      </div>
    </article>
  );
}

function CategorySection({ group }: { group: TaxonomyGroup<ComponentCatalogRecord> }) {
  const headingId = useId();

  return (
    <section className={styles.category}>
      <h2 className={styles.categoryTitle} id={headingId}>
        {group.label}
      </h2>
      <ul aria-labelledby={headingId} className={styles.grid}>
        {group.items.map((record) => (
          <li key={record.url}>
            <ComponentCard record={record} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ComponentCard({ record }: { record: ComponentCatalogRecord }) {
  const id = useId();
  const labelId = `${id}-label`;
  const descriptionId = `${id}-description`;

  return (
    <Link
      aria-describedby={descriptionId}
      aria-labelledby={labelId}
      className={styles.card}
      href={record.url}
    >
      <Image
        alt=""
        className={styles.thumbnail}
        height={THUMBNAIL_SIZE}
        src={record.thumbnail}
        width={THUMBNAIL_SIZE}
      />
      <span className={styles.text}>
        <span className={styles.label} id={labelId}>
          {record.label}
        </span>
        <span className={styles.description} id={descriptionId}>
          {record.description}
        </span>
      </span>
    </Link>
  );
}
