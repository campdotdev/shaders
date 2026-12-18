import { deriveUsageImport } from '@/lib/usage-import';

import type { ComponentCatalogRecord } from './catalog';
import type { PropRow } from './props';
import type { DocsPage } from './types';

export interface MarkdownSources {
  getDocsPage: (slugs: string[]) => Promise<DocsPage | null>;
  getComponentsCatalog: () => Promise<ComponentCatalogRecord[]>;
  getComponentProps: (slug: string) => Promise<PropRow[]>;
  componentPages: Record<string, { usageSnippet: string }>;
}

export function escapeTableCell(text: string): string {
  return text.replace(/\|/g, '\\|');
}

function code(text: string): string {
  return `\`${escapeTableCell(text)}\``;
}

function fence(lang: string, body: string): string {
  return ['```' + lang, body, '```'].join('\n');
}

const TABLE_HEADER = ['| Prop | Type | Default | Description |', '| --- | --- | --- | --- |'];

function defaultCell(row: PropRow): string {
  if (row.defaultSummary !== undefined) return code(row.defaultSummary);
  if (row.defaultValue !== undefined) return 'see below';

  return '';
}

export function renderComponentMarkdown(
  record: ComponentCatalogRecord,
  entry: { usageSnippet: string },
  props: PropRow[],
): string {
  const tableRows = props.map(
    (row) =>
      `| ${code(row.name)} | ${code(row.type)} | ${defaultCell(row)} | ${escapeTableCell(row.description)} |`,
  );
  const longDefaults = props.flatMap((row) =>
    row.defaultValue !== undefined && row.defaultSummary === undefined
      ? [{ name: row.name, defaultValue: row.defaultValue }]
      : [],
  );

  const sections = [
    `# ${record.label}`,
    record.description,
    `[Live demo](${record.url})`,
    '## Usage',
    fence('tsx', `${deriveUsageImport(entry.usageSnippet)}\n\n${entry.usageSnippet}`),
    '## API Reference',
    [...TABLE_HEADER, ...tableRows].join('\n'),
  ];

  if (longDefaults.length > 0) {
    sections.push('### Defaults too long for the table');

    for (const { name, defaultValue } of longDefaults) {
      sections.push(`\`${name}\`:`, fence('tsx', defaultValue));
    }
  }

  return `${sections.join('\n\n')}\n`;
}

export function renderDocMarkdown(page: DocsPage): string {
  const body = page.body.trim();

  if (body.startsWith('# ')) return `${body}\n`;

  return `# ${page.frontmatter.title}\n\n${body}\n`;
}

export async function renderPageMarkdown(
  slugs: string[],
  sources: MarkdownSources,
): Promise<string | null> {
  const [head, slug, ...rest] = slugs;

  if (head === 'components') {
    if (slug === undefined || rest.length > 0) return null;
    const entry = sources.componentPages[slug];

    if (entry === undefined) return null;
    const record = (await sources.getComponentsCatalog()).find(
      (candidate) => candidate.url === `/components/${slug}`,
    );

    if (record === undefined) return null;

    return renderComponentMarkdown(record, entry, await sources.getComponentProps(slug));
  }

  const page = await sources.getDocsPage(slugs);

  return page === null ? null : renderDocMarkdown(page);
}
