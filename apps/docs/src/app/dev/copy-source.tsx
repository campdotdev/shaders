'use client';

import { COPY_ANNOUNCEMENTS, useClipboardCopy } from '@/lib/use-clipboard-copy';

import layout from './tidal-stone-copy/copy.module.css';

export function CopySource({ source }: { source: string }) {
  const { status, copy } = useClipboardCopy();

  return (
    <section className={layout.source}>
      <div className={layout.actions}>
        <p>These functions require the local preview build of Shaders.</p>
        <span role="status">{COPY_ANNOUNCEMENTS[status]}</span>
        <button onClick={() => copy(source)} type="button">
          Copy React
        </button>
      </div>
      <pre>
        <code>{source}</code>
      </pre>
    </section>
  );
}
