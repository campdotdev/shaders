'use client';

import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';

import { useReducedMotion } from 'motion/react';

import { usePauseHeroWhile } from '@/components/home-hero/hero-pause';
import { useCanHover } from '@/lib/use-can-hover';

import { type HeldBy, type HeldStage, heldStoryReducer, STILL } from './story-state';

const CardContext = createContext<RefObject<HTMLLIElement | null> | null>(null);

export function StoryCard({ className, children }: { className?: string; children: ReactNode }) {
  const cardRef = useRef<HTMLLIElement>(null);

  return (
    <li className={className} ref={cardRef}>
      <CardContext value={cardRef}>{children}</CardContext>
    </li>
  );
}

function useCardPointer(
  onEnter: () => void,
  onLeave?: () => void,
  { enabled = true, onMove }: { enabled?: boolean; onMove?: (event: PointerEvent) => void } = {},
): RefObject<boolean> {
  const cardRef = useContext(CardContext);
  const canHover = useCanHover();
  const reducedMotion = useReducedMotion() === true;
  const pointerOnCardRef = useRef(false);
  const callbacksRef = useRef({ onEnter, onLeave, onMove });

  useEffect(() => {
    callbacksRef.current = { onEnter, onLeave, onMove };
  });

  useEffect(() => {
    const card = cardRef?.current;

    if (!card || !canHover || reducedMotion || !enabled) return undefined;

    let entersOnMove = false;
    const onPointerEnter = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pointerOnCardRef.current = true;
      callbacksRef.current.onMove?.(event);
      callbacksRef.current.onEnter();
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      callbacksRef.current.onMove?.(event);
      if (!entersOnMove) return;
      entersOnMove = false;
      callbacksRef.current.onEnter();
    };
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      entersOnMove = false;
      pointerOnCardRef.current = false;
      callbacksRef.current.onLeave?.();
    };

    card.addEventListener('pointerenter', onPointerEnter);
    card.addEventListener('pointermove', onPointerMove);
    card.addEventListener('pointerleave', onPointerLeave);

    if (card.matches(':hover')) {
      pointerOnCardRef.current = true;
      if (callbacksRef.current.onMove) entersOnMove = true;
      else callbacksRef.current.onEnter();
    }

    return () => {
      card.removeEventListener('pointerenter', onPointerEnter);
      card.removeEventListener('pointermove', onPointerMove);
      card.removeEventListener('pointerleave', onPointerLeave);

      if (pointerOnCardRef.current) {
        pointerOnCardRef.current = false;
        callbacksRef.current.onLeave?.();
      }
    };
  }, [cardRef, canHover, reducedMotion, enabled]);

  return pointerOnCardRef;
}

export interface Story {
  playing: boolean;
  plays: number;
  onStoryEnd: () => void;
}

export function useStory(): Story {
  const [story, setStory] = useState({ playing: false, plays: 0 });
  const pointerOnCardRef = useCardPointer(() =>
    setStory((current) =>
      current.playing ? current : { playing: true, plays: current.plays + 1 },
    ),
  );

  const onStoryEnd = () => {
    const keepGoing = pointerOnCardRef.current;

    setStory((current) =>
      keepGoing ? { playing: true, plays: current.plays + 1 } : { ...current, playing: false },
    );
  };

  return { ...story, onStoryEnd };
}

export type { HeldBy, HeldStage } from './story-state';

export interface HeldStory {
  stage: HeldStage;
  plays: number;
  heldBy: HeldBy;
  onStoryEnd: () => void;
  onPushStart: () => void;
  onPushEnd: () => void;
}

interface HeldStoryOptions {
  enabled?: boolean;
  onPointerMove?: (event: PointerEvent) => void;
  pausesHero?: boolean;
}

function useCardInView(watching: boolean): boolean {
  const cardRef = useContext(CardContext);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const card = cardRef?.current;

    if (!watching || !card) return undefined;
    const observer = new IntersectionObserver(([entry]) =>
      setInView(entry?.isIntersecting ?? false),
    );

    observer.observe(card);

    return () => observer.disconnect();
  }, [cardRef, watching]);

  return watching && inView;
}

export function useHeldStory({
  enabled = true,
  onPointerMove,
  pausesHero = false,
}: HeldStoryOptions = {}): HeldStory {
  const [story, dispatch] = useReducer(heldStoryReducer, STILL);
  const reducedMotion = useReducedMotion() === true;
  const pushingRef = useRef(false);
  const pointerOnCardRef = useCardPointer(
    () => dispatch({ type: 'pointer-enter' }),
    () => dispatch({ type: 'pointer-leave' }),
    { enabled, onMove: onPointerMove },
  );
  const canPush = enabled && !reducedMotion;

  const onPushStart = useCallback(() => {
    if (!canPush) return;
    pushingRef.current = true;
    dispatch({ type: 'push-start' });
  }, [canPush]);

  const onPushEnd = useCallback(() => {
    pushingRef.current = false;
    dispatch({ type: 'push-end' });
  }, []);

  useEffect(
    () => () => {
      if (!pushingRef.current) return;
      pushingRef.current = false;
      dispatch({ type: 'push-end' });
    },
    [canPush],
  );

  usePauseHeroWhile(useCardInView(pausesHero) && story.stage !== 'still');

  const onStoryEnd = useCallback(() => {
    dispatch({
      type: 'ending-landed',
      pointerOnCard: pointerOnCardRef.current,
      pushing: pushingRef.current,
    });
  }, [pointerOnCardRef]);

  return { ...story, onStoryEnd, onPushStart, onPushEnd };
}
