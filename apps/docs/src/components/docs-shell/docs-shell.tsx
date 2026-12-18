import type { ReactNode } from 'react';

import { DocsNavDropdown } from '@/components/docs-nav-dropdown/docs-nav-dropdown';
import { DocsSidebar } from '@/components/docs-sidebar/docs-sidebar';
import { getDocsSidebarTree } from '@/content/nav';
import type { SidebarSection } from '@/content/types';

import styles from './docs-shell.module.css';

interface DocsShellProps {
  section: SidebarSection;
  children: ReactNode;
}

export async function DocsShell({ section, children }: DocsShellProps) {
  const tree = await getDocsSidebarTree(section);

  return (
    <div className="site-gutter">
      <div className={`site-container ${styles.shell}`}>
        <DocsSidebar tree={tree} />
        <div className={styles.main}>
          <div className={styles.content}>
            <DocsNavDropdown
              fallbackLabel={section === 'components' ? 'Components' : 'Documentation'}
              tree={tree}
            />
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
