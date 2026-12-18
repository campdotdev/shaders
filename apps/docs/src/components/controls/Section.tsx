import { type ReactNode, useId } from 'react';

import styles from './controls.module.css';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();

  return (
    <div aria-labelledby={headingId} className={styles.section} role="group">
      <div className={styles.sectionHeader}>
        <p className={styles.sectionTitle} id={headingId}>
          {title}
        </p>
      </div>
      {children}
    </div>
  );
}
