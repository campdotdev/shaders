import { useId } from 'react';

import type { Favorite } from '@/content/homepage';

import { FavoritesList } from './favorites-list';
import { FavoritesReveal } from './favorites-reveal';
import styles from './favorites.module.css';

export function Favorites({ favorites }: { favorites: Favorite[] }) {
  const headingId = useId();

  return (
    <section className={`site-gutter ${styles.section}`} data-pagefind-ignore="all">
      <FavoritesReveal className={styles.grid}>
        <h2 className={styles.heading} id={headingId}>
          Add some fun to your website
        </h2>
        <FavoritesList favorites={favorites} labelledBy={headingId} />
      </FavoritesReveal>
    </section>
  );
}
