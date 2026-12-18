'use client';

import type { ReactNode } from 'react';

import { ScrollArea } from '@/components/scroll-area/scroll-area';

import styles from './demo-layout.module.css';

const FADE_END_THRESHOLD_PX = 16;

const FADE_START_THRESHOLD_PX = 12;

export function DemoLayout({ controls, children }: { controls: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.layout}>
      <div>{children}</div>
      <aside className={styles.controls}>
        <ControlsScroller>{controls}</ControlsScroller>
      </aside>
    </div>
  );
}

export function ControlsScroller({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <ScrollArea
      className={className === undefined ? styles.scroller : `${styles.scroller} ${className}`}
      edgeFades="both"
      overflowEdgeThreshold={{ yStart: FADE_START_THRESHOLD_PX, yEnd: FADE_END_THRESHOLD_PX }}
      viewportClassName={styles.viewport}
    >
      {children}
    </ScrollArea>
  );
}
