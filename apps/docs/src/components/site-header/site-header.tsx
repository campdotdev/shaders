import Link from 'next/link';

import { GitHubIcon } from '@/components/icons/github';
import { LogoMark } from '@/components/icons/logo-mark';
import { Search } from '@/components/search/search';
import { SiteNav } from '@/components/site-nav/site-nav';

import { REPO_URL, SITE_LINKS } from './links';
import styles from './site-header.module.css';

export function SiteHeader() {
  return (
    <header className={`site-gutter ${styles.header}`} data-pagefind-ignore="all">
      <div className={`site-container ${styles.row}`}>
        <Link aria-label="Shaders home" className={styles.logo} href="/">
          <LogoMark />
        </Link>
        <div className={styles.actions}>
          <Search />
          <nav aria-label="Site" className={styles.nav}>
            {SITE_LINKS.map((link) => (
              <Link className={styles.link} href={link.href} key={link.href}>
                {link.label}
              </Link>
            ))}
            <a
              aria-label="GitHub repository"
              className={styles.iconLink}
              href={REPO_URL}
              rel="noreferrer"
              target="_blank"
            >
              <GitHubIcon />
            </a>
          </nav>
        </div>
        <SiteNav />
      </div>
    </header>
  );
}
