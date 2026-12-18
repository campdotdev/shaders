'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { Popover } from '@base-ui/react/popover';

import navRowStyles from '@/components/nav-row/nav-row.module.css';
import popupStyles from '@/components/popup/popup.module.css';
import visuallyHiddenStyles from '@/components/visually-hidden/visually-hidden.module.css';

import { pickCurrentSection } from './current-section';
import styles from './page-toc.module.css';

export interface PageTocSection {
  id: string;
  label: string;
}

const OPEN_DELAY_MS = 150;

function useCurrentSection(ids: string[]): [string | undefined, (id: string) => void] {
  const [currentId, setCurrentId] = useState(ids[0]);
  const chosenRef = useRef<string | null>(null);
  const key = ids.join('|');

  const choose = useCallback((id: string) => {
    chosenRef.current = id;
    setCurrentId(id);
  }, []);

  useEffect(() => {
    const elements: HTMLElement[] = [];

    for (const id of key.split('|')) {
      const element = document.getElementById(id);

      if (element) elements.push(element);
    }

    let frame = 0;

    const measure = () => {
      frame = 0;

      const { index, held } = pickCurrentSection({
        tops: elements.map((element) => element.getBoundingClientRect().top),
        chosenIndex: elements.findIndex((element) => element.id === chosenRef.current),
        viewportHeight: window.innerHeight,
        scrollTop: window.scrollY,
        scrollHeight: document.documentElement.scrollHeight,
      });

      if (!held) chosenRef.current = null;

      setCurrentId(elements[index]?.id);
    };

    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [key]);

  return [currentId, choose];
}

export function PageToc({ sections }: { sections: PageTocSection[] }) {
  const [open, setOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);
  const [activeId, choose] = useCurrentSection(sections.map((section) => section.id));

  return (
    <div className={styles.dock} ref={dockRef}>
      <Popover.Root onOpenChange={setOpen} open={open}>
        <Popover.Trigger className={styles.trigger} delay={OPEN_DELAY_MS} openOnHover>
          <span className={visuallyHiddenStyles.srOnly}>On this page</span>
          {sections.map((section) => (
            <span
              aria-hidden="true"
              className={styles.line}
              data-active={section.id === activeId || undefined}
              key={section.id}
            />
          ))}
        </Popover.Trigger>
        <Popover.Portal container={dockRef}>
          <Popover.Positioner align="center" side="right" sideOffset={6}>
            <Popover.Popup className={`${popupStyles.popup} ${popupStyles.menu} ${styles.popup}`}>
              <nav aria-label="On this page">
                <ul className={styles.list}>
                  {sections.map((section) => (
                    <li key={section.id}>
                      <a
                        aria-current={section.id === activeId ? 'location' : undefined}
                        className={`${navRowStyles.row} ${styles.row}`}
                        href={`#${section.id}`}
                        onClick={() => {
                          choose(section.id);
                          setOpen(false);
                        }}
                      >
                        {section.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
