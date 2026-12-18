import type { ReactNode } from 'react';

import { DocsShell } from '@/components/docs-shell/docs-shell';
import { SectionBanner } from '@/components/section-banner/section-banner';

export default function GalleryLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SectionBanner title="Gallery" />
      <DocsShell section="components">{children}</DocsShell>
    </>
  );
}
