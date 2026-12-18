'use client';

import { domMin, LazyMotion, m, useReducedMotion, type Variants } from 'motion/react';

import { EASE_OUT } from '@/lib/easing';

import styles from './favorites.module.css';

const CARD_TAB_PATH = 'M24 168C24 145.417 0 123.022 0 83.98C0 44.937 24 22.542 24 0Z';

const SLIDE_IN_SECONDS = 0.25;

const LEAVE_SECONDS = 0.15;

const NAME_FADE_IN_SECONDS = 0.15;
const NAME_DELAY_SECONDS = 0.08;

const SLIDE_STRIP_VARIANTS: Variants = {
  hidden: {
    x: '100%',
    visibility: 'hidden',
    transition: { duration: LEAVE_SECONDS, ease: EASE_OUT },
  },
  shown: {
    x: 0,
    visibility: 'visible',
    transition: { duration: SLIDE_IN_SECONDS, ease: EASE_OUT },
  },
};

const SLIDE_NAME_VARIANTS: Variants = {
  hidden: {
    opacity: 0,
    transition: { duration: LEAVE_SECONDS, ease: EASE_OUT },
  },
  shown: {
    opacity: 1,
    transition: { duration: NAME_FADE_IN_SECONDS, delay: NAME_DELAY_SECONDS, ease: EASE_OUT },
  },
};

const FADE_SECONDS = 0.15;

const FADE_STRIP_VARIANTS: Variants = {
  hidden: {
    opacity: 0,
    visibility: 'hidden',
    transition: { duration: FADE_SECONDS, ease: EASE_OUT },
  },
  shown: {
    opacity: 1,
    visibility: 'visible',
    transition: { duration: FADE_SECONDS, ease: EASE_OUT },
  },
};

export function CardTab({ shortName, shown }: { shortName: string; shown: boolean }) {
  const reducedMotion = useReducedMotion() === true;

  return (
    <LazyMotion features={domMin} strict>
      <m.div
        animate={shown ? 'shown' : 'hidden'}
        aria-hidden
        className={styles.cardTab}
        data-card-tab
        initial="hidden"
        variants={reducedMotion ? FADE_STRIP_VARIANTS : SLIDE_STRIP_VARIANTS}
      >
        <svg className={styles.cardTabShape} preserveAspectRatio="none" viewBox="0 0 24 168">
          <path d={CARD_TAB_PATH} />
        </svg>
        <m.span
          className={styles.cardTabName}
          variants={reducedMotion ? undefined : SLIDE_NAME_VARIANTS}
        >
          {shortName}
        </m.span>
      </m.div>
    </LazyMotion>
  );
}
