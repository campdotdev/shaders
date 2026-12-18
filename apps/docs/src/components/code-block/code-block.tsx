import { ScrollArea } from '@/components/scroll-area/scroll-area';
import { CODE_THEME_NAME } from '@/lib/code-theme';
import { type CodeLang, getHighlighter } from '@/lib/shiki';

import styles from './code-block.module.css';

interface CodeBlockProps {
  source: string;
  lang?: CodeLang;
}

export async function CodeBlock({ source, lang = 'tsx' }: CodeBlockProps) {
  const highlighter = await getHighlighter();
  const html = highlighter.codeToHtml(source, {
    lang,
    theme: CODE_THEME_NAME,
    transformers: [
      {
        pre(node) {
          delete node.properties.tabindex;
        },
      },
    ],
  });

  return (
    <div className={styles.codeBlock}>
      <ScrollArea orientation="horizontal" viewportClassName={styles.viewport}>
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </ScrollArea>
    </div>
  );
}
