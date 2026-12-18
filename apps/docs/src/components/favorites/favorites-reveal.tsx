'use client';

import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';

import type { MotionValue } from 'motion/react';

import { useHeroProgress } from '@/components/home-hero/hero-progress';

import { cardRevealAt, itemRevealAt, revealAt, revealStartAt } from './reveal-scrub';

const REVEAL_LINE = '0%';

type Reveal = 'pending' | 'shown';

export function FavoritesReveal({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [reveal, setReveal] = useState<Reveal>();
  const heroProgress = useHeroProgress();

  useLayoutEffect(() => {
    const grid = gridRef.current;

    setReveal(undefined);
    if (!grid || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    if (grid.getBoundingClientRect().top < window.innerHeight) return undefined;
    if (heroProgress) return scrubReveal(grid, heroProgress);
    setReveal('pending');
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setReveal('shown');
        observer.disconnect();
      },
      { rootMargin: `0px 0px ${REVEAL_LINE} 0px` },
    );

    observer.observe(grid);

    return () => observer.disconnect();
  }, [heroProgress]);

  return (
    <div className={className} data-reveal={reveal} ref={gridRef}>
      {children}
    </div>
  );
}

function scrubReveal(grid: HTMLElement, progress: MotionValue<number>) {
  const heading = grid.querySelector<HTMLElement>(':scope > h2');
  const cards = [...grid.querySelectorAll<HTMLElement>('li')];
  const count = cards.length + 1;
  let cardHeight = cards[0]?.offsetHeight ?? 0;
  let start: number | null = null;

  const apply = (at: number) => {
    if (start === null && grid.getBoundingClientRect().top < window.innerHeight) {
      start = revealStartAt(at);
    }
    const reveal = revealAt(at, start);

    if (heading) heading.style.opacity = String(itemRevealAt(reveal, 0, count));
    cards.forEach((card, index) => {
      const { y, mask } = cardRevealAt(itemRevealAt(reveal, index + 1, count), cardHeight);

      card.style.transform = y > 0 ? `translateY(${y}px)` : '';
      card.style.maskImage = mask === 'none' ? '' : mask;
    });
  };
  const observer = new ResizeObserver(() => {
    cardHeight = cards[0]?.offsetHeight ?? 0;
    apply(progress.get());
  });

  observer.observe(grid);
  apply(progress.get());
  const unsubscribe = progress.on('change', apply);

  return () => {
    unsubscribe();
    observer.disconnect();
    if (heading) heading.style.opacity = '';
    for (const card of cards) {
      card.style.transform = '';
      card.style.maskImage = '';
    }
  };
}
