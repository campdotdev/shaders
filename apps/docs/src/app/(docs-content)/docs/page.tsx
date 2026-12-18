import type { Metadata } from 'next';
import Link from 'next/link';

import { Breadcrumbs } from '@/components/breadcrumbs/breadcrumbs';
import { DOCS_TRAIL_ROOT, getDocsHomeSections } from '@/content/nav';
import type { ResolvedNavGroup } from '@/content/types';

import styles from './page.module.css';

export const metadata: Metadata = {
  title: 'Documentation',
  description: 'Every page in the Shaders docs, grouped by section.',
};

export default async function DocsHome() {
  const sections = await getDocsHomeSections();

  return (
    <article className="prose">
      <Breadcrumbs className={styles.breadcrumbs} crumbs={DOCS_TRAIL_ROOT} />
      <h1>Documentation</h1>
      <p>Every page in the docs, grouped by section.</p>
      <div data-pagefind-ignore="all">
        {sections.map((section) => (
          <DocsSection group={section} key={section.label} level={2} />
        ))}
      </div>
    </article>
  );
}

function DocsSection({ group, level }: { group: ResolvedNavGroup; level: 2 | 3 }) {
  const Heading = level === 2 ? 'h2' : 'h3';

  return (
    <section className={styles.section}>
      <Heading>{group.label}</Heading>
      <ul className={styles.list}>
        {group.items.map((item) =>
          'items' in item ? (
            <li key={item.label}>
              <DocsSection group={item} level={3} />
            </li>
          ) : (
            <li key={item.url}>
              <Link href={item.url}>{item.label}</Link>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}
