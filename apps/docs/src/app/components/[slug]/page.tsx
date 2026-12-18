import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { Breadcrumbs } from '@/components/breadcrumbs/breadcrumbs';
import { CodeBlock } from '@/components/code-block/code-block';
import { CopySourceProvider } from '@/components/controls';
import { PageActions } from '@/components/page-actions/page-actions';
import { PageToc, type PageTocSection } from '@/components/page-toc/page-toc';
import { Pagination } from '@/components/pagination/pagination';
import { PropsTable } from '@/components/props-table/props-table';
import { getComponentsCatalog, getComponentsTree } from '@/content/catalog';
import { DOCS_TRAIL_ROOT } from '@/content/nav';
import { getComponentProps } from '@/content/props';
import { flattenTaxonomy } from '@/content/taxonomy';
import type { DocsBreadcrumb } from '@/content/types';
import { deriveUsageImport } from '@/lib/usage-import';

import { COMPONENT_PAGES } from '../demo-registry';
import styles from './page.module.css';

export const dynamicParams = false;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return Object.keys(COMPONENT_PAGES).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const record = (await getComponentsCatalog()).find((c) => c.url === `/components/${slug}`);

  if (!record) return {};

  return { title: record.label, description: record.description };
}

export default async function ComponentPage({ params }: PageProps) {
  const { slug } = await params;
  const entry = COMPONENT_PAGES[slug];
  const catalog = await getComponentsCatalog();
  const record = catalog.find((c) => c.url === `/components/${slug}`);

  if (!entry || !record) notFound();

  const ordered = flattenTaxonomy(await getComponentsTree());
  const index = ordered.findIndex((candidate) => candidate.url === record.url);
  const previous = ordered[index - 1] ?? null;
  const next = ordered[index + 1] ?? null;
  const Island = entry.Island;

  const crumbs: DocsBreadcrumb[] = [
    ...DOCS_TRAIL_ROOT,
    { label: 'Components', url: '/components' },
    { label: record.label, url: record.url },
  ];

  const sections: PageTocSection[] = [
    { id: slug, label: record.label },
    { id: 'usage', label: 'Usage' },
    { id: 'api-reference', label: 'API Reference' },
  ];

  return (
    <div>
      <Breadcrumbs className={styles.breadcrumbs} crumbs={crumbs} />
      <CopySourceProvider>
        <div id={slug}>
          <header className={styles.header}>
            <div className={styles.heading}>
              <h1 className={styles.title}>{record.label}</h1>
              <p className={styles.description}>{record.description}</p>
            </div>
            <PageActions
              markdownUrl={`/md${record.url}.md`}
              target={{
                kind: 'component',
                componentName: record.componentName,
                siblings: entry.copySiblings,
              }}
            />
          </header>
          <Island />
        </div>
      </CopySourceProvider>
      <PageToc sections={sections} />
      <div className={styles.sections}>
        <section className={styles.section} id="usage">
          <h2 className={styles.sectionTitle}>Usage</h2>
          {entry.usageNotes === undefined ? null : (
            <div className={styles.prose}>{entry.usageNotes}</div>
          )}
          <CodeBlock source={deriveUsageImport(entry.usageSnippet)} />
          <CodeBlock source={entry.usageSnippet} />
        </section>
        <section className={styles.section} id="api-reference">
          <h2 className={styles.sectionTitle}>API Reference</h2>
          <p className={styles.prose}>Customize the shader with the following props.</p>
          <PropsTable rows={await getComponentProps(slug)} />
        </section>
        <Pagination next={next} prev={previous} />
      </div>
    </div>
  );
}
