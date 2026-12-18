import Image from 'next/image';
import { type ReactNode, useId } from 'react';

import { FEATURE_CARDS, type FeatureCardId } from '@/content/homepage';

import { ExtensibleIllustration } from './extensible-illustration';
import styles from './features.module.css';
import { PerformantIllustration } from './performant-illustration';
import { ReactiveIllustration } from './reactive-illustration';
import { StoryCard } from './story';

const ILLUSTRATION_WIDTH = 312;
const ILLUSTRATION_HEIGHT = 309;

function StaticIllustration({ src }: { src: string }) {
  return (
    <Image
      alt=""
      aria-hidden
      className={styles.illustration}
      height={ILLUSTRATION_HEIGHT}
      src={src}
      width={ILLUSTRATION_WIDTH}
    />
  );
}

const ILLUSTRATIONS: Record<FeatureCardId, ReactNode> = {
  composable: <StaticIllustration src="/features/composable.png" />,
  performant: <PerformantIllustration />,
  reactive: <ReactiveIllustration />,
  extensible: <ExtensibleIllustration />,
};

export function Features() {
  const headingId = useId();

  return (
    <section className={`site-gutter ${styles.section}`} data-pagefind-ignore="all">
      <div className={styles.container}>
        <h2 className={styles.heading} id={headingId}>
          We’ll handle the complex stuff
        </h2>
        <ul aria-labelledby={headingId} className={styles.grid}>
          {FEATURE_CARDS.map((card) => (
            <StoryCard className={styles.card} key={card.id}>
              <div className={styles.window}>{ILLUSTRATIONS[card.id]}</div>
              <div className={styles.text}>
                <h3 className={styles.title}>{card.title}</h3>
                <p className={styles.description}>{card.description}</p>
              </div>
            </StoryCard>
          ))}
        </ul>
      </div>
    </section>
  );
}
