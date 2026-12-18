import { Accordion } from '@base-ui/react/accordion';

import { CodeBlock } from '@/components/code-block/code-block';
import { ChevronDownIcon } from '@/components/icons/chevron-down';
import type { PropRow } from '@/content/props';
import { splitInlineCode } from '@/lib/inline-code';

import styles from './props-table.module.css';

interface PropsTableProps {
  rows: PropRow[];
}

export function PropsTable({ rows }: PropsTableProps) {
  return (
    <Accordion.Root className={styles.table} hiddenUntilFound multiple>
      <div aria-hidden="true" className={styles.head}>
        <span>Props</span>
        <span className={styles.headDefault}>Default</span>
        <span className={styles.headType}>Type</span>
      </div>
      {rows.map((row) => (
        <Accordion.Item className={styles.row} key={row.name} value={row.name}>
          <Accordion.Header className={styles.header}>
            <Accordion.Trigger className={styles.trigger}>
              <span className={styles.name}>{row.name}</span>
              <span className={styles.default}>
                <DefaultSummary row={row} />
              </span>
              <span className={styles.type}>
                <code>{row.type}</code>
              </span>
              <ChevronDownIcon className={styles.chevron} />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel className={styles.panel}>
            <dl className={styles.details}>
              <dt>Description</dt>
              <dd className={styles.description}>
                <Description text={row.description} />
              </dd>
              <dt>Type</dt>
              <dd>
                <CodeBlock lang="ts" source={row.type} />
              </dd>
              {row.defaultValue === undefined ? null : (
                <>
                  <dt>Default</dt>
                  <dd>
                    <CodeBlock lang="ts" source={row.defaultValue} />
                  </dd>
                </>
              )}
            </dl>
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}

function Description({ text }: { text: string }) {
  return splitInlineCode(text).map((segment, index) =>
    segment.code ? <code key={index}>{segment.text}</code> : segment.text,
  );
}

function DefaultSummary({ row }: { row: PropRow }) {
  if (row.defaultSummary !== undefined) return <code>{row.defaultSummary}</code>;
  if (row.defaultValue !== undefined) return <code>[…]</code>;

  return <span className={styles.none}>—</span>;
}
