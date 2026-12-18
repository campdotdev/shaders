'use client';

import { useRef, useState } from 'react';

import { Menu } from '@base-ui/react/menu';

import { formatJsx, useCopySource } from '@/components/controls';
import { CheckIcon } from '@/components/icons/check';
import { ChevronDownIcon } from '@/components/icons/chevron-down';
import { CopyIcon } from '@/components/icons/copy';
import popupStyles from '@/components/popup/popup.module.css';
import visuallyHiddenStyles from '@/components/visually-hidden/visually-hidden.module.css';
import type { Composition } from '@/compositions/define';
import { generateFromStore } from '@/compositions/generate';
import { type CompositionDefaults, isCompositionStore } from '@/compositions/store';
import { deriveUsageImport } from '@/lib/usage-import';
import { COPY_ANNOUNCEMENTS, useClipboardCopy } from '@/lib/use-clipboard-copy';

import styles from './page-actions.module.css';

type CopyTarget =
  | {
      kind: 'component';
      componentName: string;
      siblings?: readonly string[];
    }
  | {
      kind: 'composition';
      composition: Composition;
      defaults: CompositionDefaults;
    };

interface PageActionsProps {
  target: CopyTarget;
  markdownUrl?: string;
}

const COPY_ICON_SIZE = 16;

export function PageActions({ target, markdownUrl }: PageActionsProps) {
  const store = useCopySource();
  const { status, copy } = useClipboardCopy();
  const markdownCopy = useClipboardCopy();
  const boxRef = useRef<HTMLDivElement>(null);

  const [markdown, setMarkdown] = useState<string | null>(null);
  const markdownRequest = useRef<Promise<void> | null>(null);

  const prefetchMarkdown = () => {
    if (markdownUrl === undefined || markdown !== null || markdownRequest.current !== null) {
      return;
    }

    markdownRequest.current = fetch(markdownUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`${response.status} for ${markdownUrl}`);

        return response.text();
      })
      .then(setMarkdown, () => {
        markdownRequest.current = null;
      });
  };

  const copyMarkdown = () => {
    if (markdown !== null) markdownCopy.copy(markdown);
  };

  const copyReact = () => {
    if (store === null) return;

    if (target.kind === 'composition') {
      if (isCompositionStore(store)) {
        copy(generateFromStore(target.composition, target.defaults, store));
      }

      return;
    }

    const jsx = formatJsx(target, store.getSnapshot());

    copy(`${deriveUsageImport(jsx)}\n\n${jsx}`);
  };

  return (
    <div className={styles.actions} ref={boxRef}>
      <button
        className={markdownUrl === undefined ? `${styles.copy} ${styles.copyAlone}` : styles.copy}
        data-copied={status === 'copied' || undefined}
        disabled={store === null}
        onClick={copyReact}
        type="button"
      >
        <span aria-hidden="true" className={styles.glyph}>
          <CopyIcon className={styles.copyGlyph} height={COPY_ICON_SIZE} width={COPY_ICON_SIZE} />
          <CheckIcon className={styles.checkGlyph} />
        </span>
        Copy React
      </button>
      <span aria-live="polite" className={visuallyHiddenStyles.srOnly}>
        {COPY_ANNOUNCEMENTS[status]}
      </span>
      <span aria-live="polite" className={visuallyHiddenStyles.srOnly}>
        {COPY_ANNOUNCEMENTS[markdownCopy.status]}
      </span>
      {markdownUrl === undefined ? null : (
        <Menu.Root
          onOpenChange={(open) => {
            if (open) prefetchMarkdown();
          }}
        >
          <Menu.Trigger
            aria-label="More copy options"
            className={styles.more}
            data-copied={markdownCopy.status === 'copied' || undefined}
          >
            <span aria-hidden="true" className={styles.glyph}>
              <ChevronDownIcon className={styles.chevronGlyph} />
              <CheckIcon className={styles.checkGlyph} />
            </span>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner align="end" anchor={boxRef} side="bottom" sideOffset={6}>
              <Menu.Popup className={`${popupStyles.popup} ${popupStyles.menu} ${styles.popup}`}>
                <Menu.Item
                  className={styles.row}
                  disabled={markdown === null}
                  onClick={copyMarkdown}
                >
                  Copy as markdown
                </Menu.Item>
                <Menu.LinkItem
                  className={styles.row}
                  closeOnClick
                  href={markdownUrl}
                  rel="noopener"
                  target="_blank"
                >
                  View as markdown
                </Menu.LinkItem>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      )}
    </div>
  );
}
