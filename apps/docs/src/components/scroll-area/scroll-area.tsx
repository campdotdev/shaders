'use client';

import type { ReactNode, Ref } from 'react';

import { ScrollArea as BaseScrollArea } from '@base-ui/react/scroll-area';

import styles from './scroll-area.module.css';

interface ScrollAreaProps {
  orientation?: 'vertical' | 'horizontal';
  className?: string;
  viewportClassName?: string;
  viewportRef?: Ref<HTMLDivElement>;
  overflowEdgeThreshold?: number | Partial<Record<'xStart' | 'xEnd' | 'yStart' | 'yEnd', number>>;
  edgeFades?: 'both' | 'manual';
  children: ReactNode;
}

export function ScrollArea({
  orientation = 'vertical',
  className,
  viewportClassName,
  viewportRef,
  overflowEdgeThreshold,
  edgeFades,
  children,
}: ScrollAreaProps) {
  return (
    <BaseScrollArea.Root
      className={join(styles.root, className)}
      data-edge-fades={edgeFades}
      overflowEdgeThreshold={overflowEdgeThreshold}
    >
      <BaseScrollArea.Viewport
        className={join(styles.viewport, viewportClassName)}
        ref={viewportRef}
      >
        <BaseScrollArea.Content>{children}</BaseScrollArea.Content>
      </BaseScrollArea.Viewport>
      <BaseScrollArea.Scrollbar
        className={join(styles.scrollbar, styles[orientation])}
        orientation={orientation}
      >
        <BaseScrollArea.Thumb className={styles.thumb} />
      </BaseScrollArea.Scrollbar>
      {edgeFades !== undefined && (
        <>
          <div
            aria-hidden="true"
            className={join(styles.fade, styles.fadeStart)}
            data-scroll-fade="start"
          />
          <div
            aria-hidden="true"
            className={join(styles.fade, styles.fadeEnd)}
            data-scroll-fade="end"
          />
        </>
      )}
    </BaseScrollArea.Root>
  );
}

function join(...classes: Array<string | undefined>) {
  return classes.filter(Boolean).join(' ');
}
