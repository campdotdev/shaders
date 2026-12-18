'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { Dialog } from '@base-ui/react/dialog';

import { GitHubIcon } from '@/components/icons/github';
import { MenuToggleIcon } from '@/components/icons/menu-toggle';
import backdropStyles from '@/components/overlay-backdrop/overlay-backdrop.module.css';
import { REPO_URL, SITE_LINKS } from '@/components/site-header/links';
import visuallyHiddenStyles from '@/components/visually-hidden/visually-hidden.module.css';

import styles from './site-nav.module.css';

export function SiteNav() {
  const pathname = usePathname();
  const popupRef = useRef<HTMLDivElement>(null);

  const [openedOn, setOpenedOn] = useState<string | null>(null);

  if (openedOn !== null && openedOn !== pathname) setOpenedOn(null);

  useEffect(() => {
    const desktopLayout = window.matchMedia('(min-width: 40rem)');
    const closeInDesktopLayout = (event: MediaQueryListEvent) => {
      if (event.matches) setOpenedOn(null);
    };

    desktopLayout.addEventListener('change', closeInDesktopLayout);

    return () => desktopLayout.removeEventListener('change', closeInDesktopLayout);
  }, []);

  const open = openedOn === pathname;
  const close = () => setOpenedOn(null);

  return (
    <Dialog.Root onOpenChange={(next) => setOpenedOn(next ? pathname : null)} open={open}>
      <Dialog.Trigger
        aria-label={open ? 'Close site navigation' : 'Open site navigation'}
        className={styles.trigger}
      >
        <span className={styles.label}>Close</span>
        <MenuToggleIcon className={styles.glyph} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className={backdropStyles.backdrop} />
        <Dialog.Popup className={styles.popup} initialFocus={popupRef} ref={popupRef}>
          <Dialog.Title className={visuallyHiddenStyles.srOnly}>Site navigation</Dialog.Title>
          <nav aria-label="Site" className={styles.links}>
            {SITE_LINKS.map((link) => (
              <Link className={styles.link} href={link.href} key={link.href} onClick={close}>
                {link.label}
              </Link>
            ))}
          </nav>
          <div className={styles.social}>
            <a
              aria-label="GitHub repository"
              className={styles.iconLink}
              href={REPO_URL}
              rel="noreferrer"
              target="_blank"
            >
              <GitHubIcon />
            </a>
          </div>
          <Dialog.Close className={visuallyHiddenStyles.srOnly} tabIndex={-1}>
            Close
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
